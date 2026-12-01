function renderSettings(html) {
    return html.replace('</head>', '<link rel="stylesheet" href="/settings.css"><script defer src="/settings.js"></script></head>')
        .replace('</body>', `
            <button class="site-settings-trigger" type="button" aria-haspopup="dialog" hidden>
                <span aria-hidden="true">⚙</span> <span data-setting-text>Settings</span>
            </button>
            <dialog class="site-settings" aria-labelledby="site-settings-title">
                <header class="site-settings__header">
                    <h2 id="site-settings-title" data-setting-text>Settings</h2>
                    <form method="dialog"><button type="submit" aria-label="Close settings">×</button></form>
                </header>
                <p data-setting-text>Preferences are saved in this browser.</p>
                <label class="site-settings__row">
                    <strong data-setting-text>Language</strong>
                    <select name="language">
                        <option value="en" lang="en">English</option>
                        <option value="tr" lang="tr">Türkçe</option>
                    </select>
                </label>
                <label class="site-settings__row">
                    <strong data-setting-text>Theme</strong>
                    <select name="theme">
                        <option value="system" data-setting-text>System</option>
                        <option value="light" data-setting-text>Light</option>
                        <option value="dark" data-setting-text>Dark</option>
                    </select>
                </label>
                <h3 data-setting-text>Accessibility</h3>
                <label class="site-settings__row">
                    <span><strong data-setting-text>Underline links</strong><small data-setting-text>Make links easier to spot.</small></span>
                    <input type="checkbox" name="underlineLinks">
                </label>
                <label class="site-settings__row">
                    <span><strong data-setting-text>Reduce motion</strong><small data-setting-text>Limit animations and smooth scrolling.</small></span>
                    <input type="checkbox" name="reduceMotion">
                </label>
                <footer class="site-settings__footer">
                    <button class="site-settings__reset" type="button" data-setting-text>Restore defaults</button>
                    <p class="site-settings__status" role="status"></p>
                </footer>
            </dialog>
        </body>`);
}

module.exports = renderSettings;
