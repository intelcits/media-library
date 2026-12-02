#!/usr/bin/env python3
"""Standalone updater for MediaLibrary TMDB lists.

Downloads TMDB lists (watchlist, Argentina, International, Series & TV Shows)
with full details and cached images into data/tmdb_lists/*.json.
Can be run outside the web app.
"""
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

import media_library as mp


def progress(key, i, total, title):
    pct = int(i / total * 100) if total else 0
    print(f"  [{key}] {i}/{total} ({pct}%) - {title}", flush=True)


def menu():
    print("\n=== MediaLibrary TMDB Lists Updater ===")
    print("1. Update ALL lists")
    print("2. Update Watchlist")
    print("3. Update Argentina movies list")
    print("4. Update International movies list")
    print("5. Update Series & TV Shows")
    print("6. Exit")
    return input("Choose (1-6): ").strip()


def main():
    while True:
        choice = menu()
        if choice == "1":
            for key in ("watchlist", "argentina", "international", "series"):
                print(f"Updating {key}...")
                mp.sync_tmdb_list(key, progress=progress)
                print(f"  done: {key}")
        elif choice == "2":
            print("Updating watchlist...")
            mp.sync_tmdb_list("watchlist", progress=progress)
            print("  done")
        elif choice == "3":
            print("Updating Argentina movies list...")
            mp.sync_tmdb_list("argentina", progress=progress)
            print("  done")
        elif choice == "4":
            print("Updating International movies list...")
            mp.sync_tmdb_list("international", progress=progress)
            print("  done")
        elif choice == "5":
            print("Updating Series & TV Shows...")
            mp.sync_tmdb_list("series", progress=progress)
            print("  done")
        elif choice == "6":
            print("Bye.")
            break
        else:
            print("Invalid choice.")


if __name__ == "__main__":
    main()