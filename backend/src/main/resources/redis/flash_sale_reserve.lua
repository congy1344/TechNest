if redis.call('EXISTS', KEYS[3]) == 1 then
  return {2, 0}
end

if redis.call('EXISTS', KEYS[1]) == 0 then
  return {-1, 0}
end

local meta = redis.call('HMGET', KEYS[1], 'startsAtMs', 'endsAtMs', 'perUserLimit', 'quotaRemaining', 'stockRemaining')
local startsAt = tonumber(meta[1])
local endsAt = tonumber(meta[2])
local limit = tonumber(meta[3])
local quotaRem = tonumber(meta[4])
local stockRem = tonumber(meta[5])

local userId = ARGV[1]
local qty = tonumber(ARGV[2])
local nowMs = tonumber(ARGV[3])
local reqTtl = tonumber(ARGV[4])

if nowMs < startsAt or nowMs >= endsAt then
  return {-4, limit}
end

local used = tonumber(redis.call('HGET', KEYS[2], userId) or '0')
if used + qty > limit then
  return {-2, limit}
end

if quotaRem < qty then
  return {-3, limit}
end

if stockRem < qty then
  return {-5, limit}
end

redis.call('HINCRBY', KEYS[1], 'quotaRemaining', -qty)
redis.call('HINCRBY', KEYS[1], 'stockRemaining', -qty)
redis.call('HINCRBY', KEYS[2], userId, qty)

local metaTtl = redis.call('TTL', KEYS[1])
if metaTtl > 0 then
  redis.call('EXPIRE', KEYS[2], metaTtl)
end

redis.call('SET', KEYS[3], '1', 'EX', reqTtl)
return {1, limit}
