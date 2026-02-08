"""
A25 Platform Server Entry Point
This file exists for backwards compatibility with supervisor config.
All logic is in main.py and modules/
"""
from main import app

# Re-export app for uvicorn
__all__ = ['app']
