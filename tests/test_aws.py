import unittest
from aws.handler import classify, message

class TestPolicy(unittest.TestCase):
    def test_cold(self):
        self.assertEqual(classify([4,3,-1])[1],2)
    def test_routine(self):
        self.assertEqual(classify([12,15,10])[1],8)
    def test_message(self):
        text=message("srinagar",[2,0,-5])
        self.assertIn("112",text)
        self.assertIn("not an individual cardiac assessment",text)

if __name__=="__main__": unittest.main()
