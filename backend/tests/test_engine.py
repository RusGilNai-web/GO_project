import unittest
from app.engine import Board, simulate, BLACK, WHITE


class BoardTests(unittest.TestCase):
    def test_bounds_and_coordinates(self):
        b=Board(9)
        self.assertEqual(len(b.get_neighbors(0,0)),2)
        self.assertEqual(len(b.get_neighbors(4,4)),4)
        self.assertFalse(b.is_in_bounds(9,0))
        self.assertEqual(b.make_move(8,3,BLACK),(True,None))
        self.assertEqual(b.to_wire()[3*9+8],"black")
        self.assertEqual(Board.from_wire(9,b.to_wire()).get_stone(8,3),BLACK)

    def test_group_and_liberties(self):
        b=Board(9)
        for x,y in [(4,4),(4,5),(5,5)]:
            b.place_stone(x,y,WHITE)
        self.assertEqual(len(b.get_group(4,4)),3)
        self.assertEqual(len(b.get_liberties(4,4)),7)
        b.place_stone(5,4,BLACK)
        self.assertEqual(len(b.get_liberties(4,4)),6)

    def test_capture_multiple(self):
        b=Board(9)
        for x,y in [(0,1),(1,0)]: b.place_stone(x,y,WHITE)
        for x,y in [(0,0),(0,2),(2,0)]: b.place_stone(x,y,BLACK)
        self.assertEqual(b.make_move(1,1,BLACK),(True,None))
        self.assertEqual(b.get_stone(0,1),0)
        self.assertEqual(b.get_stone(1,0),0)

    def test_suicide_rollback(self):
        b=Board(9)
        b.place_stone(1,0,BLACK)
        b.place_stone(0,1,BLACK)
        previous=b.get_snapshot()
        self.assertEqual(b.make_move(0,0,WHITE),(False,"suicide"))
        self.assertEqual(b.get_snapshot(),previous)

    def test_capture_not_suicide(self):
        b=Board(9)
        # Black at (0,0) has no liberty until it captures the white neighbor.
        for x,y in [(0,1),(1,0)]: b.place_stone(x,y,WHITE)
        for x,y in [(0,2),(1,1),(2,0)]: b.place_stone(x,y,BLACK)
        self.assertEqual(b.make_move(0,0,BLACK),(True,None))
        self.assertEqual(b.get_stone(0,1),0)

    def test_ko(self):
        b=Board(9)
        # Classic ko: black captures (1,1) by playing (1,2), white cannot immediately recapture.
        for p in [(0,1),(1,0),(2,1)]: b.place_stone(*p,BLACK)
        for p in [(1,1),(0,2),(2,2),(1,3)]: b.place_stone(*p,WHITE)
        p0=b.to_wire()
        p1, captured, err=simulate(p0,9,1,2,"black",[p0])
        self.assertIsNone(err)
        self.assertEqual(captured,1)
        self.assertEqual(simulate(p1,9,1,1,"white",[p0,p1])[2],"ko")

    def test_score_neutral_empty_and_dead(self):
        b=Board(9)
        self.assertEqual(b.count_territory(),{0:81,1:0,2:0})
        self.assertEqual(b.score([])["score"]["white"]["total"],6.5)
        b.place_stone(3,3,BLACK)
        b.place_stone(4,4,WHITE)
        self.assertEqual(b.score([])["score"]["black"]["total"],1)
        score=b.score([4*9+4])["score"]
        self.assertEqual(score["black"]["total"],81)
        self.assertEqual(b.get_stone(4,4),WHITE)

    def test_handicap_sizes(self):
        for size in (9,13,19):
            b=Board(size)
            b.set_handicap(4)
            self.assertEqual(b.to_wire().count("black"),4)
            self.assertEqual(b.to_wire().count(None),size*size-4)
