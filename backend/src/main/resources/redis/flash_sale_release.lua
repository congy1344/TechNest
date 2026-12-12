local userId = ARGV[1]
local qty = tonumber(ARGV[2])

if tonumber(ARGV[3]) == 1 then
  redis.call('DEL', KEYS[3])
end

if redis.call('EXISTS', KEYS[1]) == 0 then
  return 0
end

redis.call('HINCRBY', KEYS[1], 'quotaRemaining', qty)
redis.call('HINCRBY', KEYS[1], 'stockRemaining', qty)

local current = tonumber(redis.call('HGET', KEYS[2], userId) or '0')
local nextVal = current - qty
if nextVal <= 0 then
  redis.call('HDEL', KEYS[2], userId)
else
  redis.call('HSET', KEYS[2], userId, nextVal)
end

return 1
