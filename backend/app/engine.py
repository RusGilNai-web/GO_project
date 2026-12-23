"""Pure Go rules. No network, persistence or user accounts here."""
from __future__ import annotations

from copy import deepcopy

EMPTY, WHITE, BLACK = 0, 1, 2
COLORS = {WHITE: "white", BLACK: "black"}
VALUES = {v: k for k, v in COLORS.items()}


class Board:
    """Coordinates are (x, y), stored as cells[x][y], just as in the original code."""

    def __init__(self, size: int):
        if size not in (9, 13, 19):
            raise ValueError("Invalid board size")
        self.size = size
        self._cells = [[EMPTY] * size for _ in range(size)]

    def is_in_bounds(self, x: int, y: int) -> bool:
        return 0 <= x < self.size and 0 <= y < self.size

    def get_stone(self, x: int, y: int) -> int | None:
        return self._cells[x][y] if self.is_in_bounds(x, y) else None

    def place_stone(self, x: int, y: int, color: int):
        if color not in COLORS:
            return False, "wrong_color"
        if not self.is_in_bounds(x, y):
            return False, "out_of_range"
        if self.get_stone(x, y) != EMPTY:
            return False, "point_occupied"
        self._cells[x][y] = color
        return True, None

    def remove_stone(self, x: int, y: int):
        if not self.is_in_bounds(x, y):
            return False, "out_of_range"
        if self.get_stone(x, y) == EMPTY:
            return False, "point_empty"
        self._cells[x][y] = EMPTY
        return True, None

    def get_neighbors(self, x: int, y: int) -> list[tuple[int, int]]:
        if not self.is_in_bounds(x, y):
            return []
        return [(a, b) for a, b in ((x+1,y),(x-1,y),(x,y+1),(x,y-1))
                if self.is_in_bounds(a, b)]

    def get_group(self, x: int, y: int) -> list[tuple[int, int]]:
        color = self.get_stone(x, y)
        if color is None:
            return []
        group = [(x, y)]
        visited = {(x, y)}
        # The list is the traversal queue, visited gives fast membership checks.
        for point in group:
            for neighbor in self.get_neighbors(*point):
                if neighbor not in visited and self.get_stone(*neighbor) == color:
                    visited.add(neighbor)
                    group.append(neighbor)
        return group

    def get_liberties(self, x: int, y: int) -> set[tuple[int, int]]:
        if self.get_stone(x, y) not in COLORS:
            return set()
        return {neighbor for point in self.get_group(x, y)
                for neighbor in self.get_neighbors(*point)
                if self.get_stone(*neighbor) == EMPTY}

    @staticmethod
    def anticolor(color: int) -> int:
        return 3 - color

    def capture_neighbors(self, x: int, y: int) -> set[tuple[int, int]]:
        color = self.get_stone(x, y)
        if color not in COLORS:
            return set()
        captured = set()
        checked = set()
        for neighbor in self.get_neighbors(x, y):
            if neighbor in checked or self.get_stone(*neighbor) != self.anticolor(color):
                continue
            group = self.get_group(*neighbor)
            checked.update(group)
            if not self.get_liberties(*neighbor):
                captured.update(group)
        for point in captured:
            self.remove_stone(*point)
        return captured

    def clone(self) -> Board:
        return deepcopy(self)

    def get_snapshot(self) -> tuple[tuple[int, ...], ...]:
        # Tuples of integers are immutable; deepcopy is unnecessary.
        return tuple(tuple(column) for column in self._cells)

    def make_move(self, x: int, y: int, color: int):
        """Apply a locally legal move. On failure the board is unchanged."""
        candidate = self.clone()
        success, error = candidate.place_stone(x, y, color)
        if not success:
            return False, error
        candidate.capture_neighbors(x, y)
        if not candidate.get_liberties(x, y):
            return False, "suicide"
        self._cells = candidate._cells
        return True, None

    def get_region_owner(self, x: int, y: int) -> int:
        if self.get_stone(x, y) != EMPTY:
            return EMPTY
        borders = {self.get_stone(*n) for p in self.get_group(x, y)
                   for n in self.get_neighbors(*p)}
        borders.discard(EMPTY)
        return next(iter(borders)) if len(borders) == 1 else EMPTY

    def count_territory(self) -> dict[int, int]:
        result = {EMPTY: 0, WHITE: 0, BLACK: 0}
        visited = set()
        for x in range(self.size):
            for y in range(self.size):
                if self.get_stone(x, y) == EMPTY and (x, y) not in visited:
                    group = self.get_group(x, y)
                    visited.update(group)
                    result[self.get_region_owner(x, y)] += len(group)
        return result

    def to_wire(self) -> list[str | None]:
        # The frontend uses row-major stones[y * size + x].
        return [COLORS.get(self._cells[x][y])
                for y in range(self.size) for x in range(self.size)]

    @classmethod
    def from_wire(cls, size: int, stones: list[str | None]) -> Board:
        if len(stones) != size * size:
            raise ValueError("Wrong number of stones")
        board = cls(size)
        for index, value in enumerate(stones):
            board._cells[index % size][index // size] = VALUES[value] if value else EMPTY
        return board

    def set_handicap(self, count: int) -> None:
        if count not in (0, 2, 3, 4):
            raise ValueError("Invalid handicap")
        low = 2 if self.size == 9 else 3
        high = self.size - 1 - low
        for x, y in [(high, low), (low, high), (high, high), (low, low)][:count]:
            self.place_stone(x, y, BLACK)

    def score(self, dead: list[int], komi: float = 6.5) -> dict:
        board = self.clone()
        for index in dead:
            board.remove_stone(index % self.size, index // self.size)
        territory = [None] * (self.size ** 2)
        visited = set()
        for y in range(self.size):
            for x in range(self.size):
                if board.get_stone(x, y) != EMPTY or (x, y) in visited:
                    continue
                group = board.get_group(x, y)
                visited.update(group)
                owner = COLORS.get(board.get_region_owner(x, y))
                for a, b in group:
                    territory[b * self.size + a] = owner
        stones = board.to_wire()
        scores = {}
        for color in ("black", "white"):
            living = stones.count(color)
            points = territory.count(color)
            compensation = komi if color == "white" else 0
            scores[color] = dict(stones=living, points=points, komi=compensation,
                                 total=living + points + compensation)
        return {"territory": territory, "score": scores}


def simulate(stones: list, size: int, x: int, y: int, color: str, previous: list[list]):
    """Return a new board and capture count; positional superko against active history."""
    board = Board.from_wire(size, stones)
    enemy = "white" if color == "black" else "black"
    before = stones.count(enemy)
    success, error = board.make_move(x, y, VALUES[color])
    if not success:
        return None, 0, {"point_occupied": "occupied", "out_of_range": "occupied"}.get(error, error)
    result = board.to_wire()
    if result in previous:
        return None, 0, "ko"
    return result, before - result.count(enemy), None
