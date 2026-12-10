if redis.call('EXISTS', KEYS[1]) == 1 then
  return 0
end

redis.call(
  'HSET',
  KEYS[1],
  'quotaRemaining', ARGV[1],
  'stockRemaining', ARGV[2],
  'perUserLimit', ARGV[3],
  'startsAtMs', ARGV[4],
  'endsAtMs', ARGV[5]
)

redis.call('DEL', KEYS[2])
for i = 8, #ARGV, 2 do
  redis.call('HSET', KEYS[2], ARGV[i], ARGV[i + 1])
end

local ttl = tonumber(ARGV[6])
redis.call('EXPIRE', KEYS[1], ttl)
if redis.call('EXISTS', KEYS[2]) == 1 then
  redis.call('EXPIRE', KEYS[2], ttl)
end

redis.call('SADD', KEYS[3], ARGV[7])
if redis.call('TTL', KEYS[3]) < ttl then
  redis.call('EXPIRE', KEYS[3], ttl)
end

return 1
