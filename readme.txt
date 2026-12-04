=== Safe Site Cleaner & Performance ===
Requires at least: 5.9
Requires PHP: 7.4
Stable tag: 1.15.0
License: GPL-2.0-or-later

Finds unused plugins, media, leftovers and database bloat, then proves the site still works.

== How it stays safe ==

1. Scanning changes nothing itself. It loads pages like a visitor, so plugins that log visits may
   record those loads.
2. An item counts as unused only if no database table, active code or rendered page points to it.
3. You choose what to clean. Nothing is preselected.
4. The database is backed up and test-restored before anything changes.
5. Files move to quarantine, outside the web folder when the host allows. Nothing is deleted.
6. Every page is checked again. If anything got worse, everything is rolled back automatically.
7. Permanent deletion needs a typed phrase. The database backup is kept unless you include it.

== Never touched ==

* Active plugins and the active theme, plus the newest default theme as a fallback
* All-in-One WP Migration backups and .wpress files
* wp-config.php, WordPress core
* Documents (PDFs and so on), and form upload folders
* Tables whose names suggest legal or business records, and tables with no known owner

== Check a page ==

The Speed tab shows a page's mobile and desktop score from Google PageSpeed Insights, what each plugin
adds to the page, and every CSS and JavaScript file with its size and how it loads. Checking changes
nothing. Sending a page address to Google is how the score is measured, so the site must be public
to get one. A free Google API key is optional and avoids the shared quota.

== Main image ==

A page check finds the hero image, using the element Google measured as largest when a score is
available, and suggests preloading it so it starts downloading before the stylesheets. Limit the
rule to the page that shows the image.

== Videos and embeds ==

Speed rules can show a click-to-load preview instead of YouTube, Vimeo and Google Maps embeds,
lazy-load embedded frames, stop click-to-play videos downloading early, and show the poster
image instead of background videos on phones. Add the class ssc-keep to leave one alone.

== Where a rule applies ==

Each rule can be limited to page types, address patterns such as /services/*, phones or desktop,
and logged-out or logged-in visitors. Phone or desktop rules need a page cache that keeps
separate copies for phones.

== Speed rules ==

The Speed tab also holds rules you switch on and off: preload fonts, stop the main image lazy-loading,
defer stylesheets, delay scripts, and drop assets for unused SureForms Pro features. Rules are saved
per site and can be copied to another site as JSON. A page check suggests fixes. Each one is tested on
up to 3 real pages through signed preview links that visitors never see, then goes live as a trial
and undoes itself if a page gets worse. These checks cannot send a form, so please try your forms.

== Other speed plugins ==

LiteSpeed Cache, WP Rocket, Autoptimize and Perfmatters are detected. Fixes they already do are not
suggested, and overlapping rules show a warning. Files they build are listed under their names.
LiteSpeed Cache, WP Rocket and WP Super Cache are cleared automatically after a change. Clear any
other cache yourself.

== Limits ==

Please know what this does not do:

* It cannot test form submissions, email sending, checkout, or pages that need a login.
* Checks cover up to 3,000 posts and 50 terms per taxonomy. Others are still protected by the
  reference scan, but their rendered output is not compared.
* Restoring the database replaces everything added since the backup.
* Tables with foreign keys or triggers are not backed up into a swappable state. They are never
  changed or dropped by this plugin.
* The backup runs in steps, so very busy sites should clean during quiet hours.
* It is not a replacement for a full off-site backup. Take one first.
* Multisite is not supported.

== WP-CLI ==

wp ssc scan
wp ssc report
wp ssc apply --low-risk --yes
wp ssc runs
wp ssc restore <run> --yes
wp ssc purge <run> --phrase="DELETE NOW"

== Changelog ==

= 1.15.0 =
* Tests no longer call a rule harmful when the only problem is that a tracker's file, such as Google's gtag.js, didn't load. Ad and tracker blockers in the tester's own browser cause this, so it is now a note that suggests testing in a private window with extensions off. A site file that fails to load is still a problem.
* The library shows what shared test reports have taught, as "Known from reports" on the rule concerned. The list ships with each release and is never downloaded.

= 1.14.0 =
* New Test reports view in the Speed tab. When a test finds a problem, the rule, the pages, what went wrong, the numbers before and after, and the site's setup are kept, along with how the test ended.
* Share a report with the plugin's author by copying or downloading it. The site's address, page addresses and your name are left out unless you choose to include the address. Nothing is sent anywhere by itself.
* A rule or suggestion that failed on this site is marked "Failed here", links to its report, and is never treated as low risk again.
* "Find which part causes it" tries each file, font, site or tracker of a rule on its own, then offers a rule with only the parts that passed.
* A rule that exists but is off is no longer suggested a second time, and a test never overwrites a rule the site already has.

= 1.13.0 =
* New rule: load duplicate files only once. When a page asks for the same script or stylesheet address more than once, only the first copy loads. Page checks suggest it when they find a duplicate.
* New rule: delay analytics and tracking until a visitor interacts. Covers Google Analytics and Tag Manager, Meta Pixel, Microsoft Clarity, Hotjar, TikTok, LinkedIn, Rybbit and Plausible. Snippets that only queue data still run, and each tracker keeps its own settings, such as a site ID. Page checks suggest it for the trackers they find; compare first, because visitors who leave without interacting aren't counted.
* Page checks now say when a page has no page cache, or when the page tells caches not to keep it (Cache-Control: no-store or private), naming LiteSpeed Cache on LiteSpeed servers.
* Delayed scripts come back with all their attributes and in their original order, and the delay can never run twice.

= 1.12.0 =
* 11 new speed rules, 24 in all: defer scripts, don't load a file on some pages, connect early to other sites, serve files from a CDN, show text while fonts load, minify HTML, lazy-render content below the fold, load the next page early, drop block editor styles on pages without blocks, remove the WordPress embed script, and tidy the page head.
* Create your own rule: choose what it does, pick files from your page checks or type them in, checked as you type, then test it like any other rule. Rules are built from these blocks, never from pasted code.
* The library has a new "Optional" status for rules a page check can't detect, and a "Not offered, and why" section explaining tricks such as combining files that this plugin leaves out on purpose.
* Page checks now also suggest connecting early to other sites, showing text while Google Fonts load, and the two new clean-ups.
* The screen works on phones and tablets: switches stay on one line and scroll sideways instead of squashing.
* Ticked boxes and chosen options look the same in every admin colour scheme.

= 1.11.0 =
* New rule library in the Speed tab: all 13 speed rules the plugin knows, with what each does, when it is suggested, what can go wrong, how to tell it worked, and its risk.
* Each rule says what it means for your site: On, Suggested, can be set up with your files, done by another plugin, or not needed, with the reason, based on the pages checked.
* Rules that need your files, such as deferring stylesheets or delaying scripts, are set up by picking from what the page checks found. Picks that usually break a page, such as the theme's main stylesheet or jQuery, are marked with a caution.
* Nothing in the library turns on by itself. A rule that fits is tested on real pages first, and only low-risk fixes can be tested together.
* Suggestions take their risk level from the library, so the two always agree.

= 1.10.0 =
* New Security tab: optional spam protection for WordPress's own log-in, lost-password, registration and comment forms. It is off until you turn a form on.
* The check is the plugin's own, on your server, with no Google, no cookies and nothing sent elsewhere. By default it is invisible: the browser solves a small puzzle in under a second. You can choose a simple sum instead, and the sum is always asked if the puzzle can't run.
* Every protected form also gets a hidden trap field, and comments sent within 3 seconds of the page loading are refused. Logged-in users are never asked.
* The tab counts what was blocked and lists recent blocks, with addresses shortened.
* If a check ever gets in the way, define SSC_SECURITY_OFF in wp-config.php or run "wp ssc security off".

= 1.9.0 =
* New Speed tab layout: rules and suggested fixes in one list, with search and filters, and a detail pane that compares a page without and with each rule.
* Fixes a page check suggests now show in the rule list, marked "Suggested", so it is clear they are not on until you test and turn them on.
* Rule history: every change to the speed rules is kept as a numbered version, with who made it and when, and any of the last 30 versions can be restored.
* What's new: the version badge at the top of the screen lists what changed in each release.
* The top of the screen says how many speed rules are on for visitors.
* Page builders' templates, such as Bricks templates, are no longer offered as pages to check or test on, and the home page is no longer listed twice.

= 1.8.0 =
* Renamed to Safe Site Cleaner & Performance. The folder, text domain and settings are unchanged.
* A page check finds the page's main image and suggests preloading it at high priority, with an optional phone image.
* Blocking stylesheets from other sites are suggested for deferring.

= 1.7.0 =
* Choose where each rule applies: page types, address patterns, phones or desktop, and logged-out or logged-in visitors.
* New rules for YouTube, Vimeo and Google Maps embeds, embedded frames, click-to-play videos and background videos.

= 1.5.0 =
* Works alongside LiteSpeed Cache, WP Rocket, Autoptimize and Perfmatters: fixes they already do are not suggested, and overlapping rules show a warning.
* WP Super Cache is cleared too, and the screen names only the caches it actually cleared.

= 1.4.1 =
* Suggested fixes are tested on real pages before they go live, as a ten-minute trial that turns itself off if a page gets worse.
* Rules can be shared with another site as a profile file, checked before anything is imported.
* New recipes remove the emoji script, jQuery Migrate and Dashicons for logged-out visitors.

= 1.2.0 =
* Check a page: Google PageSpeed scores, what each plugin adds, and every CSS and JavaScript file with its size and how it loads.
* New Settings tab for the optional PageSpeed API key.

= 1.1.0 =
* New Speed tab with rules you can switch on and off, imported or copied as JSON.

= 1.0.0 =
* First beta: finds unused plugins, media, leftovers and database bloat, backs up, cleans, checks every page again and rolls back if anything got worse.
