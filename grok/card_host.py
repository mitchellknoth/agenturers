"""Load a card inside a local, script-only MCP Apps host fixture."""


def mount_card(page, host, html, initial=None):
    # Chrome can abort in SiteInstanceImpl when the srcdoc frame's parent
    # is still about:blank. Give only the parent a site, served in memory.
    address = "http://127.0.0.1/agenturers-test-host"
    page.route(address, lambda route: route.fulfill(content_type="text/html", body=host))
    page.goto(address)
    frame = page.locator("iframe")
    assert frame.get_attribute("sandbox") == "allow-scripts"
    frame.evaluate("(el, [first, html]) => { window.first = first; el.srcdoc = html }", [initial, html])
    card = page.frame_locator("iframe")
    # Both cards declare #hero. Its presence rules out the initial empty frame.
    assert card.locator("#hero").evaluate("() => [location.href, window.origin]") == [
        "about:srcdoc",
        "null",
    ]
    return card
