import unittest
from app.bot import vertex, parse_vertex, human_profile, katago_stones, GTPError

class AdapterTests(unittest.TestCase):
    def test_vertices(self):
        for size in (9,13,19):
            for x in range(size):
                for y in range(size):
                    self.assertEqual(parse_vertex(size,vertex(size,x,y)),("move",(x,y)))
        self.assertEqual(vertex(19,8,2),"J17")
        self.assertEqual(parse_vertex(9,"PASS"),("pass",None))
        self.assertEqual(parse_vertex(9,"resign"),("resign",None))
        for bad in ("I2","A10","T1","A0","?", "A1 B2"):
            with self.assertRaises(GTPError):
                parse_vertex(9,bad)

    def test_profiles(self):
        self.assertEqual(human_profile("8 кю"),"rank_8k")
        self.assertEqual(human_profile("5 дан"),"rank_5d")

    def test_katago_board(self):
        board="MoveNum: 2 HASH: XX\n"
        for row in range(9,0,-1):
            cells=". . . . . . . . ."
            if row==4: cells=". . . X1. . . . ."
            if row==2: cells=". . . . . . . . O2"
            board+=f"{row} {cells}\n"
        self.assertEqual(katago_stones(9,board),{"black":{"D4"},"white":{"J2"}})
        with self.assertRaises(GTPError):
            katago_stones(9,"1 . . .")
