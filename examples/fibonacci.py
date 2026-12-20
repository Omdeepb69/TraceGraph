"""Fibonacci with recursion: watch the same work being repeated."""


def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)


print(fib(6))
