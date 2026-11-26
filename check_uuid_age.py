#!/usr/bin/env python3
"""Compute how many days old the pinned uuid version is compared to today."""

from datetime import datetime, date

# uuid 9.0.0 release date from npm
pinned_version_date = date(2022, 9, 5)
today = date(2026, 11, 25)

days_old = (today - pinned_version_date).days

print(f"Pinned uuid version: 9.0.0 (released {pinned_version_date})")
print(f"Latest uuid version: 14.0.3")
print(f"Today: {today}")
print(f"Days since 9.0.0 release: {days_old} days")
print(f"That's approximately {days_old // 365} years and {days_old % 365} days")