#!/usr/bin/env python3
"""One Bay Empty (Game 37) - level generator + proofs.

Rules (mirrored exactly by main/model.lua):
Two rows of washer bays (cols x 2 slots, row-major, top row
first). Drums 1..2*cols-1 sit in bays, one bay is empty - the
only workspace. Click a drum next to the empty bay to slide it
in; the slide costs the drum's weight in coins (test-spin
coins: drum weights below). Solved: drums in order 1,2,3,...
left to right, top row then bottom row, empty bay last.
Win solved with coins <= budget. Score =
(budget - coins + 20) * 10 + 150 if mission complete.

Missions: alternate (never slide same drum twice in a row),
gentle (slide 3-coin drums at most param times), weights
(slide at least one drum of each weight 1/2/3), rest (slide
the biggest drum at most param times), swift (at most param
slides), frugal (coins at most param).

Proofs: mission-constrained optimal Dijkstra bot wins all 12
within budget at exact bot_score; a greedy bot (always slide
the drum that leaves fewest misplaced slots, cheapest first)
executed for real fails all 12; endless waves 1-10 winnable
with mission. Writes main/levels.lua + tools/levels_proof.json.
"""
import heapq
import json
import os
import random

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEIGHT = {1: 2, 2: 1, 3: 3, 4: 1, 5: 2, 6: 3, 7: 1}
MISSIONS = ["alternate", "gentle", "weights", "rest",
            "swift", "frugal"]
NAMES = [
    "First Snow Wash", "Coin Slot Row", "Steam Window",
    "Night Shift Bays", "Frozen Pipe Corner", "Soap Shelf End",
    "Quiet Machines", "Blizzard Closing", "Warm Towel Row",
    "Last Bus Wash", "Deep Winter Bays", "Morning Opening",
]
# (cols, scramble slides, min optimal coins, max optimal coins)
SHAPE = [
    (3, 7, 8, 14), (3, 9, 10, 16), (3, 11, 12, 18),
    (4, 10, 14, 20), (4, 12, 16, 23), (4, 13, 17, 25),
    (4, 14, 19, 27), (4, 15, 20, 29), (4, 16, 21, 31),
    (4, 17, 22, 33), (4, 18, 24, 36), (4, 20, 26, 40),
]


_ADJ = {}


def adjacency(cols):
    if cols in _ADJ:
        return _ADJ[cols]
    adj = {}
    for s in range(2 * cols):
        r, c = divmod(s, cols)
        lst = []
        for dr, dc in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            rr, cc = r + dr, c + dc
            if 0 <= rr < 2 and 0 <= cc < cols:
                lst.append(rr * cols + cc)
        adj[s] = lst
    _ADJ[cols] = adj
    return adj


def goal_perm(cols):
    return tuple(list(range(1, 2 * cols)) + [0])


def solved(perm):
    return perm == goal_perm(len(perm) // 2)


def slide(perm, drum, cols):
    """Slide drum into the empty bay. Returns new perm or None."""
    e = perm.index(0)
    s = perm.index(drum)
    if s not in adjacency(cols)[e]:
        return None
    lst = list(perm)
    lst[e], lst[s] = lst[s], lst[e]
    return tuple(lst)


def solve(cols, start, mission="none", param=0,
          init_last=0, init_counter=0):
    """Optimal (min coins) mission-satisfying path.
    Returns (coins, [drum,...]) or (None, None)."""
    adj = adjacency(cols)
    goal = goal_perm(cols)
    big = 2 * cols - 1
    start_state = (tuple(start), init_last, init_counter)
    dist = {start_state: 0}
    prev = {}
    pq = [(0, 0, start_state)]
    tick = 0
    while pq:
        d, _, st = heapq.heappop(pq)
        if d != dist.get(st):
            continue
        perm, last, cnt = st
        if perm == goal and (mission != "weights" or cnt == 7):
            path = []
            cur = st
            while cur in prev:
                p, drum = prev[cur]
                path.append(drum)
                cur = p
            return d, path[::-1]
        e = perm.index(0)
        for s in adj[e]:
            drum = perm[s]
            nc, blocked = cnt, False
            if mission == "alternate":
                blocked = last == drum
            elif mission == "gentle":
                nc = min(param + 1,
                         cnt + (1 if WEIGHT[drum] == 3 else 0))
                blocked = nc > param
            elif mission == "rest":
                nc = min(param + 1, cnt + (1 if drum == big else 0))
                blocked = nc > param
            elif mission == "swift":
                nc = min(param + 1, cnt + 1)
                blocked = nc > param
            elif mission == "weights":
                nc = cnt | (1 << (WEIGHT[drum] - 1))
            if blocked:
                continue
            lst = list(perm)
            lst[e], lst[s] = lst[s], lst[e]
            nst = (tuple(lst), drum, nc)
            nd = d + WEIGHT[drum]
            if nd < dist.get(nst, 10 ** 9):
                dist[nst] = nd
                prev[nst] = (st, drum)
                tick += 1
                heapq.heappush(pq, (nd, tick, nst))
    return None, None


def mission_solve(cols, start, mission, max_delta=2):
    """Param logic mirror of model.lua mission_solve.
    Returns (param, coins, path) or None."""
    base_coins, base_path = solve(cols, start)
    if base_coins is None:
        return None
    if mission in ("alternate", "weights"):
        coins, path = solve(cols, start, mission, 0)
        if coins is not None and coins <= base_coins + max_delta:
            return 0, coins, path
        return None
    if mission == "gentle":
        for param in (2, 3, 4):
            coins, path = solve(cols, start, mission, param)
            if coins is not None and coins <= base_coins + max_delta:
                return param, coins, path
        return None
    if mission == "rest":
        for param in (1, 2, 3):
            coins, path = solve(cols, start, mission, param)
            if coins is not None and coins <= base_coins + max_delta:
                return param, coins, path
        return None
    if mission == "swift":
        for extra in (0, 1, 2):
            param = len(base_path) + extra
            coins, path = solve(cols, start, mission, param)
            if coins is not None and coins <= base_coins + max_delta:
                return param, coins, path
        return None
    if mission == "frugal":
        return base_coins + 1, base_coins, base_path
    return 0, base_coins, base_path


def score(budget, coins, mission_done):
    return (budget - coins + 20) * 10 + (150 if mission_done else 0)


def greedy(cols, start, budget):
    """Greedy bot executed for real: slide the drum leaving the
    fewest misplaced slots (cheapest, then lowest drum, on
    ties). Returns (won, coins, slides)."""
    adj = adjacency(cols)
    goal = goal_perm(cols)
    perm = tuple(start)
    coins = slides = 0

    def misplaced(p):
        return sum(1 for i, v in enumerate(p) if v != goal[i])

    while perm != goal and slides < 80:
        e = perm.index(0)
        best = None
        for s in adj[e]:
            drum = perm[s]
            lst = list(perm)
            lst[e], lst[s] = lst[s], lst[e]
            np_ = tuple(lst)
            key = (misplaced(np_), WEIGHT[drum], drum)
            if best is None or key < best[0]:
                best = (key, np_, drum)
        _, perm, drum = best
        coins += WEIGHT[drum]
        slides += 1
        if coins > budget:
            return False, coins, slides
    return perm == goal and coins <= budget, coins, slides


def scramble(cols, k, rng):
    adj = adjacency(cols)
    perm = goal_perm(cols)
    last = 0
    for _ in range(k):
        e = perm.index(0)
        opts = [s for s in adj[e] if perm[s] != last]
        s = rng.choice(opts)
        last = perm[s]
        lst = list(perm)
        lst[e], lst[s] = lst[s], lst[e]
        perm = tuple(lst)
    return perm


def endless_def(wave):
    """Mirror of model.lua endless_def (same LCG, same attempts)."""
    for attempt in range(200):
        state = (7000 + wave * 131 + attempt * 7919) % 2147483648

        def rnd(m):
            nonlocal state
            state = (state * 1664525 + 1013904223) % 2147483648
            return (state // 65536) % m

        cols = 4
        k = 8 + min(wave, 8)
        perm = goal_perm(cols)
        adj = adjacency(cols)
        last = 0
        for _ in range(k):
            e = perm.index(0)
            opts = [s for s in adj[e] if perm[s] != last]
            s = opts[rnd(len(opts))]
            last = perm[s]
            lst = list(perm)
            lst[e], lst[s] = lst[s], lst[e]
            perm = tuple(lst)
        if not solved(perm):
            mission = MISSIONS[(wave - 1) % len(MISSIONS)]
            got = mission_solve(cols, perm, mission, max_delta=6)
            if got:
                param, coins, path = got
                margin = max(3, 9 - wave)
                budget = coins + margin
                return {
                    "wave": wave, "cols": cols, "start": list(perm),
                    "mission": mission, "param": param,
                    "budget": budget,
                    "star2": coins + max(2, margin // 2),
                    "star3": coins + 1,
                    "bot_coins": coins, "bot_path": path,
                    "bot_score": score(budget, coins, True),
                }
    return None


def gen_level(number):
    cols, k, lo, hi = SHAPE[number - 1]
    mission = MISSIONS[(number - 1) % len(MISSIONS)]
    slack = 4 if number <= 6 else 3
    for attempt in range(4000):
        rng = random.Random(37000 + number * 100003 + attempt)
        start = scramble(cols, k, rng)
        if solved(start):
            continue
        base_coins, _ = solve(cols, start)
        if base_coins is None or not lo <= base_coins <= hi:
            continue
        # greedy must fail even at the loosest budget first
        won0, _, _ = greedy(cols, start, base_coins + 2 + slack)
        if won0:
            continue
        got = mission_solve(cols, start, mission)
        if not got:
            continue
        param, coins, path = got
        budget = coins + slack
        won, g_coins, g_slides = greedy(cols, start, budget)
        if won:
            continue
        return {
            "number": number, "name": NAMES[number - 1],
            "cols": cols, "start": list(start),
            "mission": mission, "param": param,
            "budget": budget,
            "star2": coins + max(2, slack - 1),
            "star3": coins + 1,
            "bot_coins": coins, "bot_slides": len(path),
            "bot_score": score(budget, coins, True),
            "bot_path": path,
            "greedy_coins": g_coins, "greedy_slides": g_slides,
            "attempt": attempt,
        }
    raise SystemExit("no level found for %d" % number)


def lua_levels(levels):
    lines = [
        "-- One Bay Empty campaign levels.",
        "-- GENERATED by tools/gen_levels.py - do not hand-edit.",
        "-- bot_* values are the mission-constrained optimal",
        "-- bot proof (greedy fails every level; see generator).",
        "local M = {}",
        "M.LEVELS = {",
    ]
    for lv in levels:
        lines.append(
            '  { number = %d, name = "%s", cols = %d,'
            % (lv["number"], lv["name"], lv["cols"]))
        lines.append(
            "    start = {%s}, mission = \"%s\", param = %d,"
            % (",".join(str(x) for x in lv["start"]),
               lv["mission"], lv["param"]))
        lines.append(
            "    budget = %d, star2 = %d, star3 = %d,"
            % (lv["budget"], lv["star2"], lv["star3"]))
        lines.append(
            "    bot_coins = %d, bot_score = %d, bot_path = {%s} },"
            % (lv["bot_coins"], lv["bot_score"],
               ",".join(str(x) for x in lv["bot_path"])))
    lines.append("}")
    lines.append("return M")
    return "\n".join(lines) + "\n"


def main():
    levels = [gen_level(n) for n in range(1, 13)]
    for lv in levels:
        # re-prove: bot path really solves within budget+mission
        perm = tuple(lv["start"])
        coins = 0
        for drum in lv["bot_path"]:
            perm = slide(perm, drum, lv["cols"])
            assert perm is not None
            coins += WEIGHT[drum]
        assert solved(perm) and coins == lv["bot_coins"]
        assert coins <= lv["budget"]
        won, _, _ = greedy(lv["cols"], lv["start"], lv["budget"])
        assert not won
        print("L%-2d %-20s cols=%d start=%s mission=%s/%d "
              "budget=%d bot=%d coins/%d slides score=%d "
              "greedy=%d coins/%d slides FAIL"
              % (lv["number"], lv["name"], lv["cols"], lv["start"],
                 lv["mission"], lv["param"], lv["budget"],
                 lv["bot_coins"], lv["bot_slides"],
                 lv["bot_score"], lv["greedy_coins"],
                 lv["greedy_slides"]))
    endless = []
    for wave in range(1, 11):
        d = endless_def(wave)
        assert d is not None, wave
        perm = tuple(d["start"])
        coins = 0
        for drum in d["bot_path"]:
            perm = slide(perm, drum, d["cols"])
            assert perm is not None
            coins += WEIGHT[drum]
        assert solved(perm) and coins == d["bot_coins"]
        assert coins <= d["budget"]
        endless.append(d)
        print("endless wave %-2d start=%s mission=%s/%d budget=%d "
              "bot=%d score=%d"
              % (wave, d["start"], d["mission"], d["param"],
                 d["budget"], d["bot_coins"], d["bot_score"]))
    with open(os.path.join(PROJ, "main", "levels.lua"), "w") as f:
        f.write(lua_levels(levels))
    with open(os.path.join(PROJ, "tools", "levels_proof.json"),
              "w") as f:
        json.dump({"levels": levels, "endless": endless}, f,
                  indent=1)
    print("proofs ok: bot wins 12/12 with mission, greedy "
          "fails 12/12, endless waves 1-10 winnable")


if __name__ == "__main__":
    main()
