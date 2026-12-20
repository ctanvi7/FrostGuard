"""Scheduled, opt-in regional weather check-in email. No personal health data."""
import json
import os
import time
import urllib.parse
import urllib.request
import math

CITIES = {"srinagar": (34.0837,74.7973), "gulmarg": (34.0484,74.3805),
          "pahalgam": (34.0161,75.315), "bengaluru": (12.9716,77.5946),
          "shimla": (31.1048,77.1734), "delhi": (28.6139,77.209)}

def forecast(city):
    lat, lon = CITIES[city]
    params = urllib.parse.urlencode({"latitude":lat,"longitude":lon,
        "current":"temperature_2m,apparent_temperature,wind_speed_10m",
        "hourly":"temperature_2m","forecast_hours":24,"timezone":"auto"})
    with urllib.request.urlopen("https://api.open-meteo.com/v1/forecast?"+params,timeout=10) as r:
        data=json.load(r)
    values = [data["current"]["temperature_2m"],data["current"]["apparent_temperature"],
              min(x for x in data["hourly"]["temperature_2m"] if x is not None)]
    if not all(isinstance(x,(int,float)) and math.isfinite(x) for x in values):
        raise ValueError("Invalid weather data")
    return values

def classify(values):
    low=min(values)
    # Prototype environmental policy only, not a clinical risk threshold.
    if low <= 0: return "Freezing conditions outlook", 2
    if low <= 8: return "Cold conditions outlook", 4
    return "Routine weather outlook", 8

def message(city, values):
    label, hours = classify(values)
    return (f"{city.title()}: {label}. Current {values[0]:.1f} C; feels like "
        f"{values[1]:.1f} C; forecast low {values[2]:.1f} C.\n\n"
        "This is an optional winter wellbeing check-in. Keep warm, dress in layers, "
        "avoid sudden strenuous outdoor exertion, and follow your clinician's care plan. "
        "If you wish, open FrostGuard for a resting pulse measurement. "
        "If you have possible heart attack symptoms, seek emergency help immediately "
        "(112 in India). Do not wait for a reading.\n\n"
        "This is an environmental advisory, not an individual cardiac assessment. "
        "Weather: Open-Meteo. Guidance: https://www.heart.org/en/health-topics/"
        "consumer-healthcare/what-is-cardiovascular-disease/cold-weather-and-cardiovascular-disease\n"
        "You can unsubscribe from these optional reminders using the SNS unsubscribe link.")

def handler(event, context):
    import boto3
    from botocore.exceptions import ClientError
    city=os.environ["CITY"]
    values=forecast(city)
    label,hours=classify(values)
    now=int(time.time())
    table=boto3.resource("dynamodb").Table(os.environ["STATE_TABLE"])
    sns=boto3.client("sns")
    # Atomic reservation prevents concurrent invocations from repeatedly emailing.
    # On a publish failure, allow a later hourly retry.
    try:
        table.update_item(Key={"city":city},UpdateExpression="SET next_due = :due, reserved = :now",
            ConditionExpression="attribute_not_exists(next_due) OR next_due <= :now OR (next_due > :earlier AND reserved <= :recent)",
            ExpressionAttributeValues={":due":now+hours*3600,":now":now,":earlier":now+hours*3600,":recent":now-3600})
    except ClientError as e:
        if e.response["Error"]["Code"]=="ConditionalCheckFailedException":
            return {"status":"not_due","outlook":label}
        raise
    try:
        result=sns.publish(TopicArn=os.environ["TOPIC_ARN"],Subject="FrostGuard winter check-in",Message=message(city,values))
    except Exception:
        table.update_item(Key={"city":city},UpdateExpression="SET next_due = :now",
            ConditionExpression="reserved = :now",ExpressionAttributeValues={":now":now})
        raise
    return {"status":"published","message_id":result["MessageId"],"outlook":label,"hours":hours}
