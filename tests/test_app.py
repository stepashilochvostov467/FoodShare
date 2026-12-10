import unittest
from app import can_reserve

class ReservationTests(unittest.TestCase):
    def test_available_quantity(self):
        self.assertTrue(can_reserve(3, 2))
        self.assertTrue(can_reserve(3, 3))
    def test_invalid_or_unavailable_quantity(self):
        for available, quantity in [(0, 1), (2, 3), (2, 0), (2, -1), (-1, 1), (2, True)]:
            with self.subTest(available=available, quantity=quantity):
                self.assertFalse(can_reserve(available, quantity))

if __name__ == '__main__':
    unittest.main()
