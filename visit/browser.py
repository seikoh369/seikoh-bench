# Opens the bench in a hidden browser so the bridge has a page to drive. Run with: python3 -I visit/browser.py
import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"])
        pg = await b.new_page(viewport={"width": 1280, "height": 800})
        pg.on("pageerror", lambda e: print("PAGEERR", e, flush=True))
        await pg.goto("http://localhost:5173/")
        print("page open", flush=True)
        while True: await asyncio.sleep(30)
asyncio.run(main())
