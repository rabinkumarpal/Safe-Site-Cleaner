# Safe Site Cleaner & Performance

A WordPress plugin that finds unused plugins, media, leftovers and database bloat, then checks your real pages before and after cleaning. Files go to quarantine instead of being deleted, and if a page gets worse, the cleanup rolls itself back.

> **Status: beta.** See [Testing status](#testing-status) for what has and hasn't been tested. Please don't run it on a live site without testing it on a staging copy first.

## Disclaimer

**Use this plugin at your own risk.**

- It changes your files and your database. It reduces the risk of a cleanup, but it cannot remove that risk.
- **Take your own full, off-site backup first.** The plugin's backup is stored on the same server, so it won't help if that server fails.
- **Try it on a staging copy before using it on a live site.**
- Its checks can't see everything. See [What it can't check](#what-it-cant-check).
- You decide what gets cleaned, so please review each item, especially those marked "review".
- This software is provided "as is", without warranty of any kind, under the [GPL-2.0-or-later](LICENSE) license. The authors are not liable for data loss, downtime, lost revenue or any other damage from using it.
- It is not affiliated with WordPress, Automattic, or any plugin or host named in its rules.

## How it protects your site

| Step | What happens |
|---|---|
| Scan | Reads every database table, active code and real pages. It changes nothing itself. |
| Judge | An item counts as unused only if no table, code or rendered page points to it. |
| Choose | Nothing is preselected. You pick what to clean. |
| Back up | Backs up the database, then test-restores the backup into temporary tables before relying on it. |
| Clean | Moves files to quarantine, outside the web folder when the host allows. |
| Verify | Re-checks every page and file against the earlier results. |
| Roll back | If anything got worse, it puts all files and the database back automatically. |
| Delete | Permanent deletion is a separate step that needs a typed phrase. |

### What it never touches

- Active plugins, the active theme and its parent, and the newest default theme as a fallback
- All-in-One WP Migration backups, `.wpress` files, and migration or backup plugin zips
- `wp-config.php` and WordPress core
- Documents such as PDFs, and known form upload folders
- Files changed in the last 7 days
- Tables with no known owner, or whose names suggest legal or business records (consent, payments, orders, customers)

### Renamed files

If a rebrand changed image names in the database but not on disk, the images look unused while pages show them as broken. The plugin spots these pairs, keeps the files, and offers to repair them by copying each file to the expected name.

## Requirements

- WordPress 5.9 or newer, single site only (multisite is not supported)
- PHP 7.4 or newer, using the `mysqli` database connection
- A server that can load its own pages (cleaning is disabled if it can't)
- A database user that can create and drop tables
- Free disk space of at least twice the database size

## Installation

1. Download this repository as a ZIP and rename the top folder inside it to `safe-site-cleaner`.
2. In WordPress, go to **Plugins > Add New > Upload Plugin** and upload the ZIP.
3. Activate the plugin.

Or copy the folder to `wp-content/plugins/safe-site-cleaner` and activate it.

## How to use it

### 1. Scan

Go to **Tools > Safe Site Cleaner & Performance**, choose how many revisions to keep per post, and click **Scan site**. Large sites can take several minutes. If the page closes, come back and the job continues.

### 2. Review

Results are grouped, with the reason shown for each item:

- **Low risk:** nothing points to it.
- **Review:** it looks unused, but needs your judgement. For example, an inactive plugin may hold tracking codes your live site needs.
- **Kept on purpose:** it looked unused, but something points to it or it's off limits.
- **Already broken:** files that were failing before any cleaning.

### 3. Clean

Select items, or use **Select all low-risk**, then click **Clean selected** and **Back up and clean**. Keep the page open until it finishes. The result is one of:

- **Cleaned and verified:** everything matches or improves on the earlier check.
- **Rolled back automatically:** a problem was found and listed, and your site was put back.
- **Stopped:** a safety check failed before anything changed.

### 4. Check your site yourself

Test what the plugin can't: forms, emails, checkout, logged-in pages and your page builder.

### 5. Restore or delete

Under **Past cleanups**, click **Restore or delete**:

- **Put files back only** leaves the database as it is.
- **Restore files and database** needs you to type `RESTORE`. It replaces the database with the backup, so **anything added since the cleanup is lost**, including orders and form entries.
- Restoring the database also restores login sessions, so if you signed in after the backup, you'll need to sign in again.
- **Delete permanently** needs you to type `DELETE`, or `DELETE NOW` within 24 hours of the cleanup. This frees the disk space and **cannot be undone**. The database backup is kept unless you choose to delete it too.

## Check a page

**Check a page**, in the **Speed** tab, shows how fast a page is and what is slowing it down. Checking changes nothing on your site, and it adds no code to your front end. Page builders' own templates aren't offered as pages to check, because visitors never open them. To change which post types are left out, use the `ssc_speed_not_pages` filter.

- **Speed score:** mobile and desktop scores, lab measures and suggestions from Google PageSpeed Insights, plus real-visitor numbers when Google has them. Google has to be able to reach the site, so local sites and sites behind a login get no score.
- **Page weight:** files, blocking files, CSS, JavaScript, third-party files, HTML size and uncached server response.
- **What each plugin adds:** the size of the files each plugin, theme or other site adds to the page.
- **File list:** each CSS and JavaScript file, who it belongs to, how it loads and how big it is.

File sizes are measured on disk before compression, so they are higher than what visitors download. A `~` means the server reported the size instead, and third-party files are usually measured that way.

Without an API key, tests share Google's public quota and can be refused. A [free key](https://developers.google.com/speed/docs/insights/v5/get-started) gives you your own: paste it in the **Settings** tab, where you can also test it. If the plugin wrongly decides Google can't reach your site, use the `ssc_speed_psi_reachable` filter.

## Speed rules

The **Speed** tab also holds rules that change how pages load for visitors. Rules come from suggested fixes after a page check, or from a JSON import.

The **Rules** view lists every rule, grouped by kind, and the fixes the last page check suggested, marked **Suggested**. A suggestion becomes a rule only when you test it and turn it on. Choose a rule to compare the page without it and with it, switch it **On** or **Off**, change where it applies, or **Test first**. Turning one off undoes it right away. The top of the screen always says how many rules are on for visitors.

Rules are saved per site, so copy them to another site with **Import or share**.

### Rule library

The **Library** view lists all 24 speed rules the plugin knows, grouped like the rule list. For each one it explains what the rule does, when it is suggested, what can go wrong, how to tell it worked, and how risky it is, with a Without / With comparison.

Each rule also says what it means for your site, based on the pages you have checked:

- **On** or **Off:** the site already has this rule. **Open in Rules** goes to it.
- **Suggested:** a checked page needs it. **Test and turn on** (low risk) or **Test and compare** runs the usual test on real pages.
- **Your files:** not suggested by itself, but the checked pages have stylesheets, scripts, fonts or images it could work on. Pick them under **Set up**, never by typing names. Picks that usually break a page, such as the theme's main stylesheet, jQuery or the theme's script, carry a caution.
- **Another plugin:** a speed plugin already does this job, so it isn't needed twice.
- **Not needed:** none of the checked pages needs it, with the reason. **Add it switched off** keeps it for later.

- **Optional:** a page check can't tell whether your site needs it, such as a CDN or minifying HTML. Try it if it suits your site; the test shows the difference.

Nothing in the library turns on by itself. Several low-risk suggestions can be tested together; anything riskier is tested on its own, so a problem always points to one rule.

**Create your own rule** starts from a rule that takes your own choices: files to defer, delay or not load on some pages, fonts or an image to preload, sites to connect to early, a CDN address, sections to lazy-render, or how early to load the next page. Pick files from your page checks or type them; names are checked as you type, and a name not seen on any checked page is pointed out. Rules are built from these blocks, never from pasted code, so each one stays checkable and easy to undo.

**Not offered, and why** explains popular tricks this plugin leaves out on purpose: combining files, removing version numbers from file addresses, removing unused CSS automatically, lazy-loading every image, and minifying CSS and JavaScript again.

| New in 1.12.0 | What it does |
|---|---|
| `defer_script` | Lets chosen scripts download alongside the page and run once it has been read. WordPress decides whether each can safely wait. |
| `unload_asset` | Stops loading a chosen stylesheet or script where the rule applies. Dependencies still load. |
| `preconnect` | Connects to up to six other sites as the page starts. |
| `cdn` | Moves this site's stylesheet, script, image and, if chosen, font addresses to a pull CDN, keeping the path. Addresses inside scripts stay. |
| `font_display` | Asks Google Fonts, and fonts declared in the page, to show text while they load. |
| `minify_html` | Removes indentation, blank lines and comments, keeping line breaks; pre, textarea, scripts and styles are untouched. |
| `lazy_render` | `content-visibility: auto` for sections matching a CSS selector. |
| `speculation` | Makes WordPress's own speculative loading start on hover or press, and download or fully prepare the page. |
| recipes `block_css`, `wp_embed`, `head_cleanup` | Drop block editor styles on pages without blocks, remove the embed script, tidy the page head. |

| New in 1.13.0 | What it does |
|---|---|
| `dedupe_files` | Drops later copies of a script or stylesheet address the page already loaded. Scripts with their own code are never touched. |
| `delay_tracking` | Holds back the chosen trackers (`google`, `meta`, `clarity`, `hotjar`, `tiktok`, `linkedin`, `rybbit`, `plausible`) until the first scroll, pointer, touch, key or focus. Configuration snippets that only queue data still run. |

### Known from reports (1.15.0)

Shared test reports become a list of known issues shipped with each release, shown on the rule's **Learn** pane. It is never downloaded, so nothing outside a release changes what the plugin says. The first entry: a tracker's file failing only in the "with" version of a test is usually an ad blocker in the tester's browser, so tests now list it as a note, not a problem.

### Test reports (1.14.0)

When a test finds a problem, the **Test reports** view keeps what went wrong: the rule, the pages, the problems, the numbers before and after, how the test ended, and the site's setup (WordPress, PHP, theme and active plugin versions). A rule that failed is marked **Failed here** and is no longer treated as low risk on that site. **Find which part causes it** tries each part of a multi-part rule alone and offers a rule with only the parts that passed.

**Share** shows exactly what you copy or download. Without your say-so, the site address (and port), page addresses and your name are replaced by `{site}`, "home page", "page 2". Nothing is sent anywhere by the plugin.

Page checks also report when a page has **no page cache**, or tells caches **not to keep it** (`Cache-Control: no-store` or `private`). A page cache is often the biggest speed gain there is, and it is outside what speed rules can do.

### Rule history

Every change to the speed rules is kept as a numbered version in the **History** view: what changed, who changed it and when, and which rules were on. **Restore** puts every rule back exactly as it was in that version, on or off, and the restore is recorded too. The last 30 versions are kept. A test that ends with the rule kept shows as one version, "Turned on after testing", and one that runs out of time is undone by "Automatic".

| Type | What it does | Fields |
|---|---|---|
| `preload_font` | Fetches fonts early | `files`: `.woff` or `.woff2` paths inside uploads |
| `eager_first_image` | Stops a page builder lazy-loading the image WordPress marks as highest priority | None |
| `defer_style` | Loads stylesheets without holding up the first paint | `handles`, optional `except_pages` (page IDs) |
| `delay_script` | Loads scripts on the visitor's first scroll, pointer, touch, key or focus | `handles` |
| `recipe` | Drops assets a plugin loads for features the site doesn't use | `recipe`: `sureforms_unused` |

```json
[
  { "type": "delay_script", "label": "Delay captcha", "handles": ["hcaptcha"], "enabled": true }
]
```

Rules stay off unless the JSON says `"enabled": true`, and importing a rule for the same files or handles replaces the old one. They don't run in the admin, on the login page, in the Customizer or in common page builders. To turn them off anywhere else, use the `ssc_speed_skip` filter.

### Main image (LCP)

The `preload_image` rule starts downloading the page's main image at the top of the page, at high priority, before the stylesheets that name it. This matters most for hero images set as CSS backgrounds, which page builders often use, because the browser can't find those until the CSS has loaded.

```json
{ "type": "preload_image", "label": "Preload hero", "file": "2026/05/hero.webp", "where": { "types": ["front"] } }
```

- **Finding it:** a page check finds the hero as the first element with a background image. If Google has a score for the page, it uses the element Google measured as largest instead, and says so.
- **Not suggested** when the image is already preloaded, so an image further down the page is never preloaded by mistake.
- **Phone image:** add `"phone_file"` when your page builder shows a different image on phones. Each device then fetches only its own image (phones up to 767 px wide). Don't add one otherwise, because the page would still download the full image as well.
- **Limit it to the page that shows the image** with "where", usually the home page. Preloading an image a page doesn't use wastes data.

Stylesheets from other sites that block the first paint, such as review widgets, are also suggested for deferring, as a compare-first fix.

### Videos and embeds

| Rule | What it does | Risk |
|---|---|---|
| `video_facade` | YouTube, Vimeo and Google Maps embeds show a preview with a play button, and the real player loads on click. YouTube uses its privacy-enhanced address, so it sets no cookies before play. | Compare first: visitors must click, and autoplaying embeds wait for that click |
| `lazy_iframes` | Adds `loading="lazy"` to embedded frames that don't have it. | Low |
| `video_preload` | Videos that play when clicked stop downloading first: `preload="none"` with a poster, or `"metadata"` without one. | Low |
| `video_poster_only` | Muted, autoplaying background videos with a poster become that image. Suggested for phones only. | Compare first |

- **What stays untouched:** these rules change the finished page, but never inside scripts, templates, `noscript` or comments.
- **Opting out:** to keep one embed or video as it is, add the class `ssc-keep` or the attribute `data-ssc-keep`.
- **Vimeo thumbnails:** these come from Vimeo's own API, fetched in the background so no visitor waits for them. Until one arrives, the preview is a dark box with a play button.
- **Other plugins:** if LiteSpeed Cache or WP Rocket already lazy-loads iframes, or WP Rocket already replaces YouTube embeds with a preview image, that fix isn't suggested.

### Where a rule applies

Each rule has a **Where** setting. Leave it empty and the rule applies everywhere.

| Choice | Example |
|---|---|
| Page types | Only the home page, single posts, or archives |
| Only at these addresses | `/services/*` (`*` matches anything) |
| Never at these addresses | `/checkout/*`, `/contact/` |
| Device | Phones only, or desktop only |
| Visitor | Logged-out visitors only, or logged-in users only |

- **Device choices need a mobile-aware cache.** Phones are recognised by WordPress's own check. If your page cache keeps one copy for all devices, a phone-only rule can't work reliably, so turn on your cache plugin's separate mobile cache.
- **Tests follow the setting.** "Test first" uses pages the rule applies to and loads them as the right device. A rule only for logged-in users can't be tested, because tests load pages as a logged-out visitor.
- **Profiles carry it.** A "where" travels in profiles, and the import check warns if the new site lacks a content type it names.

### Testing a rule before it goes live

Low-risk fixes apply with one click, and fixes marked "compare first" show you both versions before you decide. Either way, the test works like this:

| Step | What happens |
|---|---|
| Preview | Up to 3 pages load in frames at phone width, with and without the rule, through signed links that last 15 minutes. Visitors see nothing, and these loads are logged out and skip the page cache. |
| Measure | A small script on those links reports script errors, failed files, forms, broken images, text length, page height, stuck stylesheets, delayed scripts that never started, LCP and CLS. It then simulates a first scroll, so delayed scripts run too. |
| Decide | If anything got worse, you see what and the safe choice is to leave the rule off. |
| Trial | Turning a rule on makes it live for up to 10 minutes. The server first compares its own copy of the page. |
| Live check | The same pages load again as visitors now get them. If any got worse, the rule turns itself off. |
| Finish | When the checks pass, the rule stays on. If you close the tab, it undoes itself within about 10 minutes, as soon as WordPress cron runs or you open the Speed tab. |

The checks can't send a form, see visual details such as the wrong font, or test logged-in pages. They test only up to 3 pages, and one load on your computer is noisy, so please still try your forms and key pages. LCP and CLS need the page to paint, so they are compared only when the tab stayed in view for both loads. Otherwise they read as "Not measured" and only the other checks count. The on/off switch applies a rule straight away and skips all of this, as does `"enabled": true` in an import.

### Profiles and recipes

**Download profile** saves a site's rules as a file. On another site, **Check profile** shows what each rule would do there before anything changes, and imported rules start off unless you choose otherwise. Page exceptions travel as addresses, so they match the new site's pages.

Recipes: `sureforms_unused`, `wp_emoji`, `jquery_migrate` and `dashicons_visitors`.

### Effect of a cleanup on speed

After a cleanup, the result shows the home page's size, files and blocking files, plus the settings loaded on every page, before and after. With an API key on a public site, it also shows Google's mobile score. Unused items often don't load on pages at all, so these numbers may not change.

## Working with other speed plugins

Safe Site Cleaner & Performance is built to run alongside caching and optimization plugins. It detects these and adjusts:

| Plugin | Detected | What it reads | Cache cleared after a change |
|---|---|---|---|
| LiteSpeed Cache | Yes | CSS async, JS defer or delay, Guest Mode, image and iframe lazy load, emoji removal, CSS/JS combine. A JavaScript delay seen on a checked page also counts, since Guest Mode can apply one the settings don't show. | Yes |
| WP Rocket | Yes | Delay JavaScript | Yes |
| Autoptimize | Yes | Defer CSS, defer JS, emoji removal, CSS/JS aggregation | No (it rebuilds its own files) |
| Perfmatters | Yes | Nothing; check its settings yourself | No |
| WP Super Cache | No | None | Yes |
| W3 Total Cache | No | None | Asks it to flush |

- **No duplicate fixes:** fixes another plugin already does aren't suggested, and the Speed tab names that plugin instead.
- **Overlap warnings:** if a rule is on and another plugin does the same job, the Speed tab warns you to keep one. Two plugins delaying or deferring the same files can conflict.
- **Correct labels:** files those plugins build, such as `wp-content/litespeed/`, `wp-content/cache/min/` and `wp-content/cache/autoptimize/`, are listed under that plugin. Scripts they delay are listed as waiting for the visitor.
- **Honest cache messages:** after a change, the screen names only the caches it actually cleared. Clear any other cache yourself, such as a CDN, a host's cache, WP Fastest Cache, SiteGround or Breeze.

Only settings and hooks confirmed in each plugin's own source code are used. For anything else, the plugin is named but nothing is assumed about it.

## Spam protection (optional)

The **Security** tab adds the plugin's own check to WordPress's log-in, lost-password, registration and comment forms. Each form has its own switch, and everything is off until you turn one on. Nothing is loaded on pages without a protected form.

- **No third party:** the check runs on your server. No Google, no cookies, nothing sent to another service.
- **Invisible check (default):** the visitor's browser solves a small proof-of-work puzzle, usually in well under a second, and shows "Verified". Each answer works once and only for the form it was made for.
- **Simple question:** choose this to ask a sum such as "What is 4 + 7?" instead. The sum is also asked whenever the invisible check can't run, for example with JavaScript off or an old browser, so people are never locked out.
- **Also on every protected form:** a hidden trap field that only bots fill in. Comments sent within 3 seconds of the page loading are refused.
- **Never checked:** logged-in users, and sign-ins that don't use the wp-login.php form, such as XML-RPC, application passwords and the WordPress mobile app.

The tab counts what was blocked and lists the last 50 blocks, with the address shortened (for example `203.0.113.x`).

If a check ever stops you logging in, add `define( 'SSC_SECURITY_OFF', true );` to wp-config.php, or run `wp ssc security off`.

## WP-CLI

```bash
wp ssc scan --keep=3
```

```bash
wp ssc report --format=json
```

```bash
wp ssc apply --low-risk --yes
```

```bash
wp ssc apply --ids=abc123,def456 --yes
```

```bash
wp ssc runs
```

```bash
wp ssc resume
```

```bash
wp ssc restore <run-id> --yes
```

```bash
wp ssc purge <run-id> --phrase="DELETE NOW"
```

```bash
wp ssc security status
```

```bash
wp ssc security on --forms=login,comments --style=invisible
```

```bash
wp ssc security off
```

`--low-risk` skips your review of individual items, so read `wp ssc report` first. Command-line runs can't check logged-in admin screens.

## What it can't check

- Form submissions, email sending, checkout, and pages that need a login. Only the admin Plugins screen is checked, and only from the browser.
- Anything beyond 3,000 posts and 50 terms per taxonomy. These are still covered by the reference scan, but their pages aren't compared.
- References from outside your site, such as emails you've sent or other sites linking to your images.
- Files a plugin or theme builds names for at runtime, unless they appear on a checked page.
- Tables with foreign keys or triggers are not restored by rollback. The plugin never changes or drops them itself, but another plugin reacting to a change could.

The backup also runs in steps, so it isn't a single point-in-time snapshot. Clean during quiet hours on a busy site, and use maintenance mode if orders or submissions could come in.

Plugins that log visits may record the page checks as visits.

## Testing status

So far it has been tested on one disposable copy of a real site (about 270 pages and 20,000 files, with Bricks and ACF), on macOS with PHP's built-in server and PHP 8.5, through both WP-CLI and the admin screen.

**Tested and working:**

- Scan decisions on planted cases: renamed files, gallery images, files used only in custom tables, recent files, documents, and consent and unknown tables
- Automatic rollback when a public page breaks, and when the admin Plugins screen breaks
- Clean with repairs, followed by a full restore from the command line
- Recovery after the process was stopped during the backup, the backup test, the file move, the page re-check and a rollback
- Typed confirmation phrases, path guards, and blocking of anonymous, subscriber, author and editor API requests

**Not tested yet:**

- Restoring files and the database by clicking through the admin screen (the same code was tested from the command line)
- PHP 7.4 to 8.1, which are declared as supported but have not been run. PHP 8.2 to 8.4 passed a syntax check only.
- Apache, nginx, shared hosting, and real server time limits
- WooCommerce, tables with foreign keys or triggers, large sites, and a backup folder inside the web root

## Changelog

Release notes are in [readme.txt](readme.txt), under **Changelog**, and in the plugin under the version badge at the top of the screen (**What's new**).

## Good to know

- **Cleaning doesn't free disk space straight away.** Space is freed only when you delete the quarantine.
- **Storage location:** backups go next to your web folder when possible. If the host doesn't allow that, they go in a randomly named folder inside `wp-content` with access rules, and you'll see a warning, because some servers ignore those rules. Delete them when you're done.
- **Uninstalling** removes the plugin's setting, but leaves quarantined files and backups on disk so you can't lose them by accident. Remove the `ssc-data-*` folder yourself when you no longer need it.
- **Removed plugins** are moved without running their uninstall routines, so their data stays in the database.

## Reporting problems

Please open an issue with your WordPress and PHP versions, the result shown, and the entries under **Details**. Remove any private URLs or data first. For security problems, please don't post details publicly; use GitHub's private vulnerability reporting if it's enabled, or contact the maintainer.

## License

[GPL-2.0-or-later](LICENSE)
