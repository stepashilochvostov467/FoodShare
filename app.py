"""Учебная модель проверки доступности food-бокса."""
def can_reserve(available: int, quantity: int) -> bool:
    return isinstance(available, int) and not isinstance(available, bool) and isinstance(quantity, int) and not isinstance(quantity, bool) and available >= 0 and 0 < quantity <= available
