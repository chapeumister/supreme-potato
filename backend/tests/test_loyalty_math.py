from app.services.loyalty import free_coffees_available, free_coffees_generated, points_towards_next_free


def test_generated_free_coffees():
    assert free_coffees_generated(0) == 0
    assert free_coffees_generated(9) == 0
    assert free_coffees_generated(10) == 1
    assert free_coffees_generated(27) == 2


def test_points_towards_next():
    assert points_towards_next_free(0) == 0
    assert points_towards_next_free(7) == 7
    assert points_towards_next_free(10) == 0
    assert points_towards_next_free(27) == 7


def test_available_free_coffees():
    assert free_coffees_available(27, 0) == 2
    assert free_coffees_available(27, 1) == 1
    assert free_coffees_available(27, 2) == 0
    assert free_coffees_available(27, 4) == 0
