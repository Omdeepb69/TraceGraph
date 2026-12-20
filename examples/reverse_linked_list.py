"""Reverse a linked list: turn one arrow around at a time."""


class Node:
    def __init__(self, val, next=None):
        self.val = val
        self.next = next


def reverse(head):
    prev = None
    curr = head
    while curr:
        nxt = curr.next
        curr.next = prev
        prev = curr
        curr = nxt
    return prev


def to_list(head):
    values = []
    while head:
        values.append(head.val)
        head = head.next
    return values


numbers = Node(1, Node(2, Node(3, Node(4))))
numbers = reverse(numbers)
print(to_list(numbers))
