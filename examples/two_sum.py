"""Two sum: remember values already seen in a hash map."""


def two_sum(nums, target):
    seen = {}
    for i in range(len(nums)):
        needed = target - nums[i]
        if needed in seen:
            return [seen[needed], i]
        seen[nums[i]] = i
    return []


print(two_sum([11, 2, 15, 7], 9))
