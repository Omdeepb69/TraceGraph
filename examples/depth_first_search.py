"""Depth-first search: follow one path to its end before trying the next."""

graph = {
    "A": ["B", "C"],
    "B": ["D"],
    "C": ["D", "E"],
    "D": ["F"],
    "E": ["F"],
    "F": [],
}
visited = []


def dfs(node):
    visited.append(node)
    for neighbour in graph[node]:
        if neighbour not in visited:
            dfs(neighbour)


dfs("A")
print(visited)
