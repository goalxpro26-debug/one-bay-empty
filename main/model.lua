-- One Bay Empty: pure game model. Exact mirror of
-- tools/gen_levels.py (same rules, same solver optimum, same
-- endless LCG) so Python proof scores match the shipped game.
--
-- Two rows of washer bays (cols x 2 slots, row-major, top row
-- first). Drums 1..2*cols-1 sit in bays, one bay is empty: the
-- only workspace. Sliding a drum next to the empty bay into it
-- costs the drum's weight in coins. Solved: drums in order
-- left to right, top row then bottom row, empty bay last.
-- Win solved with coins <= budget.
local M = {}

M.WEIGHT = { 2, 1, 3, 1, 2, 3, 1 } -- drum 1..7 coin cost
M.MISSIONS = { "alternate", "gentle", "weights", "rest",
               "swift", "frugal" }
M.MISSION_TEXT = {
  alternate = "Mission: never slide the same drum twice in a row",
  gentle = "Mission: slide 3-coin drums at most %d times",
  weights = "Mission: slide a drum of each weight, 1, 2 and 3",
  rest = "Mission: let the biggest drum rest, slide it at most %d times",
  swift = "Mission: solve in at most %d slides",
  frugal = "Mission: finish with coins at most %d",
}

function M.mission_text(def)
  local t = M.MISSION_TEXT[def.mission] or ""
  if def.mission == "alternate" or def.mission == "weights" then
    return t
  end
  return string.format(t, def.param)
end

function M.goal(cols)
  local g = {}
  for i = 1, 2 * cols - 1 do g[i] = i end
  g[2 * cols] = 0
  return g
end

function M.solved(perm)
  for i = 1, #perm - 1 do
    if perm[i] ~= i then return false end
  end
  return perm[#perm] == 0
end

function M.empty_slot(perm)
  for i = 1, #perm do
    if perm[i] == 0 then return i end
  end
  return 0
end

function M.drum_slot(perm, drum)
  for i = 1, #perm do
    if perm[i] == drum then return i end
  end
  return 0
end

-- Slots adjacent to slot s (1-based, row-major, 2 rows).
function M.adjacent(cols, s)
  local r = math.floor((s - 1) / cols) -- 0 top, 1 bottom
  local c = (s - 1) % cols
  local out = {}
  if r > 0 then out[#out + 1] = s - cols end
  if r < 1 then out[#out + 1] = s + cols end
  if c > 0 then out[#out + 1] = s - 1 end
  if c < cols - 1 then out[#out + 1] = s + 1 end
  return out
end

function M.can_slide(cols, perm, drum)
  local e = M.empty_slot(perm)
  local s = M.drum_slot(perm, drum)
  for _, a in ipairs(M.adjacent(cols, e)) do
    if a == s then return true end
  end
  return false
end

function M.mission_ok(def, st)
  local kind = def.mission
  if kind == "alternate" then return st.repeats == 0
  elseif kind == "gentle" then return st.heavy <= def.param
  elseif kind == "weights" then return st.weights == 7
  elseif kind == "rest" then return st.big <= def.param
  elseif kind == "swift" then return st.moves <= def.param
  elseif kind == "frugal" then return st.coins <= def.param end
  return true
end

-- Live "mission still possible" check for the HUD.
function M.mission_live(def, st)
  local kind = def.mission
  if kind == "alternate" then return st.repeats == 0
  elseif kind == "gentle" then return st.heavy <= def.param
  elseif kind == "rest" then return st.big <= def.param
  elseif kind == "swift" then return st.moves <= def.param
  elseif kind == "frugal" then return st.coins <= def.param end
  return true
end

function M.score(budget, coins, mission_done)
  return (budget - coins + 20) * 10
    + (mission_done and 150 or 0)
end

function M.stars(def, coins)
  if coins <= def.star3 then return 3
  elseif coins <= def.star2 then return 2
  elseif coins <= def.budget then return 1 end
  return 0
end

function M.new_state(def)
  local perm = {}
  for i = 1, #def.start do perm[i] = def.start[i] end
  return {
    perm = perm, last = 0, coins = 0, moves = 0, repeats = 0,
    heavy = 0, big = 0, weights = 0, history = {},
  }
end

local function snapshot(st)
  local perm = {}
  for i = 1, #st.perm do perm[i] = st.perm[i] end
  return { perm = perm, last = st.last, coins = st.coins,
    moves = st.moves, repeats = st.repeats, heavy = st.heavy,
    big = st.big, weights = st.weights }
end

-- Slide drum into the empty bay. Returns true + coin cost, or
-- false + reason ("far" when not next to the empty bay).
-- Mutates st on success only.
function M.slide(def, st, drum)
  if not M.can_slide(def.cols, st.perm, drum) then
    return false, "far"
  end
  st.history[#st.history + 1] = snapshot(st)
  local cost = M.WEIGHT[drum]
  if st.last == drum then st.repeats = st.repeats + 1 end
  if cost == 3 then st.heavy = st.heavy + 1 end
  if drum == 2 * def.cols - 1 then st.big = st.big + 1 end
  local bit = 2 ^ (cost - 1)
  if math.floor(st.weights / bit) % 2 == 0 then
    st.weights = st.weights + bit
  end
  local e = M.empty_slot(st.perm)
  local s = M.drum_slot(st.perm, drum)
  st.perm[e], st.perm[s] = st.perm[s], st.perm[e]
  st.last = drum
  st.coins = st.coins + cost
  st.moves = st.moves + 1
  return true, cost
end

function M.undo(st)
  local snap = table.remove(st.history)
  if not snap then return false end
  for k, v in pairs(snap) do st[k] = v end
  return true
end

----------------------------------------------------------------
-- Optimal mission-satisfying solver (autoplay bot + endless
-- budget). Dijkstra with Dial buckets (integer coin costs)
-- over (perm code, last drum, mission counter). Returns coins,
-- path of drums; or nil. Mirror of solve() in
-- tools/gen_levels.py: same optimum, so scores match.
----------------------------------------------------------------
local function encode(perm)
  local code, mult = 0, 1
  for i = 1, #perm do
    code = code + perm[i] * mult
    mult = mult * 8
  end
  return code
end

function M.solve_from(def, st)
  local cols = def.cols
  local mission, param = def.mission, def.param
  -- If the player already broke the mission, the bot just
  -- solves for the win instead of chasing a dead mission.
  if (mission == "alternate" and st.repeats > 0)
      or (mission == "gentle" and st.heavy > param)
      or (mission == "rest" and st.big > param)
      or (mission == "swift" and st.moves > param)
      or (mission == "frugal" and st.coins > param) then
    mission, param = "none", 0
  end
  local cap = 0
  if mission == "alternate" then cap = 1
  elseif mission == "gentle" or mission == "rest"
      or mission == "swift" then cap = param + 1
  elseif mission == "weights" then cap = 8 end
  local function init_counter()
    if mission == "alternate" then
      return math.min(1, st.repeats)
    elseif mission == "gentle" then
      return math.min(param + 1, st.heavy)
    elseif mission == "rest" then
      return math.min(param + 1, st.big)
    elseif mission == "swift" then
      return math.min(param + 1, st.moves)
    elseif mission == "weights" then return st.weights end
    return 0
  end
  local function key(code, last, counter)
    return (code * 8 + last) * (cap + 1) + counter
  end
  local goal_code = encode(M.goal(cols))
  local start_code = encode(st.perm)
  local skey = key(start_code, st.last, init_counter())
  local dist = { [skey] = 0 }
  local prev = {} -- key -> {prev_key, drum}
  local buckets = { [0] = { { st.perm, st.last,
                               init_counter() } } }
  local max_coins = 0
  local big = 2 * cols - 1
  local w = 0
  while w <= max_coins + 3 do
    local bucket = buckets[w]
    if bucket then
      for _, s in ipairs(bucket) do
        local perm, last, counter = s[1], s[2], s[3]
        local code = encode(perm)
        local k = key(code, last, counter)
        if dist[k] == w then
          if code == goal_code and (mission ~= "weights"
              or counter == 7) then
            local path = {}
            local cur = k
            while prev[cur] do
              table.insert(path, 1, prev[cur][2])
              cur = prev[cur][1]
            end
            return w, path
          end
          local e = M.empty_slot(perm)
          for _, slot in ipairs(M.adjacent(cols, e)) do
            local drum = perm[slot]
            local nc, blocked = counter, false
            if mission == "alternate" then
              if last == drum then blocked = true end
            elseif mission == "gentle" then
              nc = math.min(param + 1, counter
                + (M.WEIGHT[drum] == 3 and 1 or 0))
              if nc > param then blocked = true end
            elseif mission == "rest" then
              nc = math.min(param + 1,
                counter + (drum == big and 1 or 0))
              if nc > param then blocked = true end
            elseif mission == "swift" then
              nc = math.min(param + 1, counter + 1)
              if nc > param then blocked = true end
            elseif mission == "weights" then
              local bit = 2 ^ (M.WEIGHT[drum] - 1)
              if math.floor(counter / bit) % 2 == 0 then
                nc = counter + bit
              end
            end
            if not blocked then
              local nperm = {}
              for i = 1, #perm do nperm[i] = perm[i] end
              nperm[e], nperm[slot] = nperm[slot], nperm[e]
              local nw = w + M.WEIGHT[drum]
              local nk = key(encode(nperm), drum, nc)
              if dist[nk] == nil or nw < dist[nk] then
                dist[nk] = nw
                prev[nk] = { k, drum }
                if not buckets[nw] then buckets[nw] = {} end
                local b = buckets[nw]
                b[#b + 1] = { nperm, drum, nc }
                if nw > max_coins then max_coins = nw end
              end
            end
          end
        end
      end
    end
    w = w + 1
    if w > 300 then break end
  end
  return nil
end

function M.solve(def)
  return M.solve_from(def, M.new_state(def))
end

-- Param logic mirror of mission_solve() in gen_levels.py.
local function mission_solve(def, max_delta)
  max_delta = max_delta or 2
  local base_def = { cols = def.cols, start = def.start,
    mission = "none", param = 0 }
  local base_coins, base_path = M.solve(base_def)
  if not base_coins then return nil end
  local mission = def.mission
  if mission == "alternate" or mission == "weights" then
    def.param = 0
    local coins, path = M.solve(def)
    if coins and coins <= base_coins + max_delta then
      return coins, path
    end
    return nil
  elseif mission == "gentle" then
    for _, param in ipairs({ 2, 3, 4 }) do
      def.param = param
      local coins, path = M.solve(def)
      if coins and coins <= base_coins + max_delta then
        return coins, path
      end
    end
    return nil
  elseif mission == "rest" then
    for _, param in ipairs({ 1, 2, 3 }) do
      def.param = param
      local coins, path = M.solve(def)
      if coins and coins <= base_coins + max_delta then
        return coins, path
      end
    end
    return nil
  elseif mission == "swift" then
    for extra = 0, 2 do
      def.param = #base_path + extra
      local coins, path = M.solve(def)
      if coins and coins <= base_coins + max_delta then
        return coins, path
      end
    end
    return nil
  elseif mission == "frugal" then
    def.param = base_coins + 1
    return base_coins, base_path
  end
  def.param = 0
  return base_coins, base_path
end

-- Endless wave def. LCG + attempt loop mirror gen_levels.py
-- exactly (1664525 keeps products under 2^53, Lua doubles exact).
function M.endless_def(wave)
  for attempt = 0, 199 do
    local state = (7000 + wave * 131 + attempt * 7919)
      % 2147483648
    local function rnd(m)
      state = (state * 1664525 + 1013904223) % 2147483648
      return math.floor(state / 65536) % m
    end
    local cols = 4
    local k = 8 + math.min(wave, 8)
    local perm = M.goal(cols)
    local last = 0
    for _ = 1, k do
      local e = M.empty_slot(perm)
      local opts = {}
      for _, s in ipairs(M.adjacent(cols, e)) do
        if perm[s] ~= last then opts[#opts + 1] = s end
      end
      local s = opts[rnd(#opts) + 1]
      last = perm[s]
      perm[e], perm[s] = perm[s], perm[e]
    end
    if not M.solved(perm) then
      local def = {
        name = "Endless Wave " .. wave, cols = cols,
        start = perm,
        mission = M.MISSIONS[(wave - 1) % #M.MISSIONS + 1],
        param = 0,
      }
      local coins, path = mission_solve(def, 6)
      if coins then
        local margin = math.max(3, 9 - wave)
        def.budget = coins + margin
        def.star2 = coins + math.max(2, math.floor(margin / 2))
        def.star3 = coins + 1
        def.bot_coins = coins
        def.bot_path = path
        def.bot_score = M.score(def.budget, coins, true)
        return def
      end
    end
  end
  return nil
end

return M
