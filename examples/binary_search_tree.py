"""Binary search tree: insert values, then read them back in order."""


class TreeNode:
    def __init__(self, val):
        self.val = val
        self.left = None
        self.right = None


def insert(root, val):
    if root is None:
        return TreeNode(val)
    if val < root.val:
        root.left = insert(root.left, val)
    else:
        root.right = insert(root.right, val)
    return root


def in_order(node, out):
    if node is None:
        return
    in_order(node.left, out)
    out.append(node.val)
    in_order(node.right, out)


root = None
for value in [8, 3, 10, 1, 6, 14]:
    root = insert(root, value)

result = []
in_order(root, result)
print(result)
