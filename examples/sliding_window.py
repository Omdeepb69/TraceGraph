"""Sliding window: the largest sum of any three neighbours."""


def best_window(nums, size):
    total = sum(nums[:size])
    best = total
    left = 0
    for right in range(size, len(nums)):
        total += nums[right]
        total -= nums[left]
        left += 1
        best = max(best, total)
    return best


print(best_window([2, 1, 5, 1, 3, 2, 4], 3))
