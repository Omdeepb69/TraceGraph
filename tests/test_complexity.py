"""Unit tests for complexity profiler and step statistics."""

from tracegraph_engine.analyzer.complexity import ComplexityProfiler


def test_empty_frames_profiling():
    profiler = ComplexityProfiler()
    stats = profiler.profile_trace([])
    assert stats.total_steps == 0
    assert stats.observed_growth_hint == "O(1)"


def test_linear_growth_estimation():
    profiler = ComplexityProfiler()
    # 50 steps with N = 20
    hint = profiler.estimate_growth(total_steps=50, n=20)
    assert "O(N)" in hint


def test_quadratic_growth_estimation():
    profiler = ComplexityProfiler()
    # 400 steps with N = 20
    hint = profiler.estimate_growth(total_steps=400, n=20)
    assert "O(N²)" in hint or "Quadratic" in hint


def test_constant_growth_estimation():
    profiler = ComplexityProfiler()
    hint = profiler.estimate_growth(total_steps=8, n=100)
    assert "O(1)" in hint


def test_frame_metrics_aggregation():
    profiler = ComplexityProfiler()
    mock_frames = [
        {
            "line_number": 1,
            "event_type": "call",
            "function_name": "foo",
            "call_stack": [{"function_name": "foo"}],
            "local_scope": {"arr": [1, 2, 3, 4, 5]},
        },
        {
            "line_number": 2,
            "event_type": "line",
            "function_name": "foo",
            "call_stack": [{"function_name": "foo"}, {"function_name": "bar"}],
            "local_scope": {"arr": [1, 2, 3, 4, 5]},
        },
        {
            "line_number": 2,
            "event_type": "return",
            "function_name": "foo",
            "call_stack": [{"function_name": "foo"}],
            "local_scope": {"arr": [1, 2, 3, 4, 5]},
        },
    ]

    stats = profiler.profile_trace(mock_frames)
    assert stats.total_steps == 3
    assert stats.max_stack_depth == 2
    assert stats.line_counts[2] == 2
    assert stats.line_counts[1] == 1
    assert stats.call_counts["foo"] == 1
    assert stats.input_size_estimate == 5
