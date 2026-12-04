/* Safe Site Cleaner, Speed tab. Rule names go in as text nodes, never as HTML. */
(function () {
	'use strict';
	var ui = window.SSCUI, el = ui.el, api = ui.api, box = ui.box, show = ui.show, icon = ui.icon;

	var trial = false, trialIds = [], others = [], overlaps = [], types = [];
	var rules = null, loadError = '';
	// What is on screen: the view, the list filter and search, the chosen item and its detail pane.
	var view = /^#(library|check|share|history|reports)$/.test(location.hash) ? location.hash.slice(1) : 'rules';
	var reportCount = 0, reportFocus = null;
	var filter = 'all', query = '', selected = null, pane = 'overview', fixSig = '';
	var viewsHost = el('div', {}), work = el('div', {});

	function fail(err) { render(box('bad', err.message)); }

	function keep(d) {
		trial = d.trial;
		trialIds = d.trial_ids || [];
		others = d.others || [];
		overlaps = d.overlaps || [];
		types = d.types || types;
		reportCount = d.reports || 0;
		setRules(d.rules);
	}

	function setRules(list) {
		rules = list || [];
		lib = null; // What the library says depends on the rules, so it is read again when next needed.
		loadError = '';
		ui.setStatus(rules.filter(function (r) { return r.enabled; }).length);
	}

	function lines(text) { return text.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean); }

	/* Only what was really cleared. Other caches, a CDN or the host's, are the owner's to clear. */
	function cleared(list) {
		return (list && list.length ? 'Cleared: ' + list.join(', ') + '. ' : '') + 'If the site also uses another cache, such as a CDN or your host\'s cache, clear it too, then check the site in a private window.';
	}

	/* ---------- What each kind of rule does, in two columns: without it and with it ---------- */

	var KINDS = {
		preload_font: ['Fonts and images', 'font'],
		preload_image: ['Fonts and images', 'image'],
		eager_first_image: ['Fonts and images', 'image'],
		defer_style: ['Stylesheets and scripts', 'code'],
		delay_script: ['Stylesheets and scripts', 'code'],
		lazy_iframes: ['Videos and embeds', 'play'],
		video_facade: ['Videos and embeds', 'play'],
		video_preload: ['Videos and embeds', 'play'],
		video_poster_only: ['Videos and embeds', 'play'],
		font_display: ['Fonts and images', 'font'],
		defer_script: ['Stylesheets and scripts', 'code'],
		unload_asset: ['Stylesheets and scripts', 'code'],
		preconnect: ['Delivery and CDN', 'globe'],
		cdn: ['Delivery and CDN', 'globe'],
		minify_html: ['Page and navigation', 'gauge'],
		lazy_render: ['Page and navigation', 'gauge'],
		speculation: ['Page and navigation', 'gauge'],
		dedupe_files: ['Stylesheets and scripts', 'code'],
		delay_tracking: ['Stylesheets and scripts', 'code'],
		recipe: ['Clean-ups', 'puzzle']
	};
	var TRACKERS = { google: 'Google Analytics and Tag Manager', meta: 'Meta Pixel', clarity: 'Microsoft Clarity', hotjar: 'Hotjar', tiktok: 'TikTok Pixel', linkedin: 'LinkedIn Insight Tag', rybbit: 'Rybbit', plausible: 'Plausible' };
	function trackerNames(keys) { return (keys || []).map(function (k) { return TRACKERS[k] || k; }); }
	var GROUPS = ['Fonts and images', 'Stylesheets and scripts', 'Delivery and CDN', 'Page and navigation', 'Videos and embeds', 'Clean-ups'];

	function kind(type) { return KINDS[type] || ['Other', 'gauge']; }

	function detail(r) {
		if (r.type === 'preload_image') { return r.file ? r.file + (r.phone_file ? ' (phones: ' + r.phone_file + ')' : '') : ''; }
		if (r.providers) { return r.providers.join(', ') + (r.nocookie && r.providers.indexOf('youtube') >= 0 ? ' (YouTube privacy mode)' : ''); }
		if (r.origins) { return r.origins.join(', '); }
		if (r.trackers) { return trackerNames(r.trackers).join(', '); }
		if (r.type === 'cdn') { return r.url ? r.url + ' (' + (r.types || []).join(', ') + ')' : ''; }
		if (r.type === 'lazy_render') { return r.selector || ''; }
		if (r.type === 'speculation') { return (r.mode === 'prerender' ? 'prepare the page' : 'download the page') + ', ' + (r.eagerness === 'conservative' ? 'on press' : 'on hover'); }
		if (r.type === 'unload_asset' && r.handles) { return (r.kind === 'js' ? 'script: ' : 'stylesheet: ') + r.handles.join(', '); }
		var list = r.files || r.handles;
		if (list) { return list.join(', ') + (r.except_pages && r.except_pages.length ? ' (not on page IDs ' + r.except_pages.join(', ') + ')' : ''); }
		return r.recipe || '';
	}

	function mark(cls, text) { return el('mark', { class: cls }, text); }

	/* Rows of [label, without, with, monospace?]. The changed words are marked, like a diff. */
	function describe(r) {
		var rows = [], targets = r.files || r.handles;
		// A library card shows a rule before anything is picked, so its targets may not exist yet.
		function list(items) { return items && items.length ? items.join('\n') : el('span', { class: 'absent' }, 'Chosen when you set it up'); }
		switch (r.type) {
			case 'preload_font':
				rows.push(['What happens', ['Fonts start downloading ', mark('was', 'after the stylesheet that names them'), '.'], ['Fonts start downloading ', mark('now', 'straight away'), ', so headlines can show sooner.']]);
				rows.push(['Fonts', el('span', { class: 'absent' }, 'Found by the browser later'), list(r.files), true]);
				break;
			case 'preload_image':
				rows.push(['What happens', ['The main image starts ', mark('was', 'after the stylesheets that name it'), '.'], ['The main image starts ', mark('now', 'straight away, at high priority'), '.']]);
				rows.push(['Image', el('span', { class: 'absent' }, 'Found by the browser later'), r.file ? detail(r) : list(null), true]);
				break;
			case 'eager_first_image':
				rows.push(['What happens', ['The most important image ', mark('was', 'waits for the lazy-load script'), '.'], ['The most important image ', mark('now', 'loads straight away'), '.']]);
				break;
			case 'defer_style':
				rows.push(['What happens', ['These stylesheets ', mark('was', 'hold up the first paint'), '.'], ['They load ', mark('now', 'without holding up the first paint'), '.']]);
				rows.push(['Stylesheets', list(r.handles), list(r.handles), true]);
				break;
			case 'delay_script':
				rows.push(['What happens', ['These scripts ', mark('was', 'load and run with the page'), '.'], ['They load ', mark('now', 'on the first scroll, tap, key press or focus'), '.']]);
				rows.push(['Scripts', list(r.handles), list(r.handles), true]);
				break;
			case 'lazy_iframes':
				rows.push(['What happens', ['Embedded frames ', mark('was', 'load with the page'), '.'], ['Embedded frames ', mark('now', 'load when a visitor scrolls near them'), '.']]);
				break;
			case 'video_facade':
				rows.push(['What happens', ['Each player ', mark('was', 'downloads before anyone presses play'), '.'], ['A preview with a play button shows. ', mark('now', 'The player loads on click'), '.']]);
				rows.push(['Embeds', detail(r), detail(r)]);
				break;
			case 'video_preload':
				rows.push(['What happens', ['Click-to-play videos ', mark('was', 'start downloading straight away'), '.'], ['They ', mark('now', 'download when someone presses play'), '.']]);
				break;
			case 'video_poster_only':
				rows.push(['What happens', ['Background videos ', mark('was', 'play by themselves'), '.'], ['Phones ', mark('now', 'show the poster image instead'), '.']]);
				break;
			case 'defer_script':
				rows.push(['What happens', ['These scripts ', mark('was', 'hold up the page while they download and run'), '.'], ['They download alongside the page and ', mark('now', 'run once it has been read'), '.']]);
				rows.push(['Scripts', list(r.handles), list(r.handles), true]);
				break;
			case 'unload_asset':
				rows.push(['What happens', ['This file ', mark('was', 'loads on every page'), '.'], ['It ', mark('now', 'isn\'t loaded where the rule applies'), '.']]);
				rows.push([r.kind === 'js' ? 'Script' : 'Stylesheet', list(r.handles), el('span', { class: 'absent' }, 'Not loaded'), true]);
				break;
			case 'preconnect':
				rows.push(['What happens', ['The browser connects to these sites ', mark('was', 'only when it finds their files'), '.'], ['It ', mark('now', 'connects as the page starts'), ', so their files arrive sooner.']]);
				rows.push(['Sites', el('span', { class: 'absent' }, 'Reached later'), list(r.origins), true]);
				break;
			case 'font_display':
				rows.push(['What happens', ['Text ', mark('was', 'can stay invisible until its font arrives'), '.'], ['Text ', mark('now', 'shows at once in a fallback font'), ', then switches.']]);
				break;
			case 'cdn':
				rows.push(['What happens', ['Files come ', mark('was', 'from your own server'), '.'], ['Files come ', mark('now', 'from the CDN'), ', near your visitors.']]);
				rows.push(['From', location.origin, r.url || el('span', { class: 'absent' }, 'Chosen when you set it up'), true]);
				break;
			case 'minify_html':
				rows.push(['What happens', ['The HTML ', mark('was', 'includes indentation and comments'), '.'], ['They ', mark('now', 'are removed'), '; line breaks stay.']]);
				break;
			case 'lazy_render':
				rows.push(['What happens', ['The browser ', mark('was', 'lays out the whole page at once'), '.'], ['Content far down ', mark('now', 'is laid out as a visitor scrolls near it'), '.']]);
				rows.push(['Sections', el('span', { class: 'absent' }, 'All laid out at once'), r.selector || list(null), true]);
				break;
			case 'speculation':
				rows.push(['What happens', ['The next page starts loading ', mark('was', 'when a link is clicked'), '.'], ['It starts ', mark('now', r.eagerness === 'conservative' ? 'as a link is pressed' : 'when a visitor hovers over a link'), r.mode === 'prerender' ? ', fully prepared.' : '.']]);
				break;
			case 'dedupe_files':
				rows.push(['What happens', ['The same file ', mark('was', 'loads more than once'), '.'], ['Only the first copy ', mark('now', 'loads'), '; later copies are dropped.']]);
				break;
			case 'delay_tracking':
				rows.push(['What happens', ['Analytics and tracking ', mark('was', 'load and run while the page loads'), '.'], ['They load ', mark('now', 'on the first scroll, tap, key press or focus'), '.']]);
				rows.push(['Trackers', r.trackers ? list(trackerNames(r.trackers)) : list(null), r.trackers ? list(trackerNames(r.trackers)) : list(null)]);
				break;
			case 'recipe':
				rows.push(['What happens', ['These files ', mark('was', 'load as WordPress or the plugin ships them'), '.'], [mark('now', r.what || 'Files for unused features are dropped.')]]);
				rows.push(['Recipe', r.recipe, r.recipe, true]);
				break;
			default:
				rows.push(['What happens', 'As now.', r.what || '']);
				if (targets) { rows.push(['Targets', list(targets), list(targets), true]); }
		}
		return rows;
	}

	function compare(r, rightNote, choice) {
		var head = el('div', { class: 'cmp-row cmp-head' }, [
			el('div', { class: 'cmp-cell' }, [icon('globe'), el('div', {}, [el('b', {}, 'Without'), el('small', {}, 'What visitors get now')])]),
			el('div', { class: 'cmp-cell' }, [icon('flask'), el('div', {}, [el('b', {}, 'With this rule'), el('small', {}, rightNote)])])
		]);
		var rows = describe(r).map(function (row) {
			var cls = 'v' + (row[3] ? ' code' : '');
			return el('div', { class: 'cmp-row' }, [
				el('div', { class: 'cmp-cell' }, [el('span', { class: 'k' }, row[0]), el('div', { class: cls, style: row[3] ? 'white-space:pre-line' : null }, row[1])]),
				el('div', { class: 'cmp-cell' }, [el('span', { class: 'k' }, row[0]), el('div', { class: cls, style: row[3] ? 'white-space:pre-line' : null }, row[2])])
			]);
		});
		return el('div', { class: 'ssc-compare' }, [head].concat(rows, choice ? [choice] : []));
	}

	/* ---------- The list: saved rules, plus fixes the page check suggested ---------- */

	function statusOf(r) {
		if (r.enabled && trialIds.indexOf(r.id) >= 0) { return 'testing'; }
		return r.enabled ? 'on' : 'off';
	}

	function entries() {
		var list = (rules || []).map(function (r) {
			return { key: r.id, rule: r, type: r.type, label: r.label, status: statusOf(r), problem: !!r.problem, failed: r.failed, text: [r.label, r.what, detail(r)].join(' ') };
		});
		ui.speedCheck.fixes().forEach(function (f, i) {
			list.push({ key: 'fix:' + i + ':' + f.rule.type, fix: f, type: f.rule.type, label: f.title, status: 'suggested', problem: false, failed: f.failed, text: [f.title, f.why, detail(f.rule)].join(' ') });
		});
		return list;
	}

	var FILTERS = {
		all: ['All', function () { return true; }],
		on: ['On', function (e) { return e.status === 'on' || e.status === 'testing'; }],
		off: ['Off', function (e) { return e.status === 'off'; }],
		suggested: ['Suggested', function (e) { return e.status === 'suggested'; }],
		problem: ['Problems', function (e) { return e.problem; }]
	};

	function visible(all) {
		var q = query.trim().toLowerCase();
		return all.filter(FILTERS[filter][1]).filter(function (e) { return !q || e.text.toLowerCase().indexOf(q) >= 0; });
	}

	/* Suggestions first, so a fix waiting to be tried is the first thing seen. Then rules by kind. */
	function ordered(list) {
		var out = list.filter(function (e) { return e.fix; });
		GROUPS.concat(['Other']).forEach(function (g) {
			out = out.concat(list.filter(function (e) { return !e.fix && kind(e.type)[0] === g; }));
		});
		return out;
	}

	var TAG_WORDS = { on: 'On', off: 'Off', testing: 'Testing', suggested: 'Suggested' };

	function tags(e) {
		return el('span', { class: 'tags' }, [
			e.problem ? el('span', { class: 'ssc-tag problem' }, 'Problem') : null,
			e.failed && !e.problem ? el('span', { class: 'ssc-tag problem', title: e.failed.problem }, 'Failed here') : null,
			el('span', { class: 'ssc-tag ' + e.status }, TAG_WORDS[e.status])
		]);
	}

	function rail(all, shown) {
		var search = el('input', { type: 'text', placeholder: 'Find a rule', 'aria-label': 'Find a rule', value: query, on: { input: function (e) {
			query = e.target.value;
			paint();
			var again = work.querySelector('.ssc-search input');
			if (again) { again.focus(); again.setSelectionRange(query.length, query.length); }
		} } });
		var chips = el('div', { class: 'ssc-chips', role: 'tablist' }, Object.keys(FILTERS).map(function (k) {
			var n = all.filter(FILTERS[k][1]).length;
			if ((k === 'suggested' || k === 'problem') && !n && filter !== k) { return null; }
			return el('button', { type: 'button', role: 'tab', 'aria-selected': String(filter === k), class: filter === k ? 'is-active' : '', on: { click: function () { filter = k; paint(); } } }, [
				FILTERS[k][0], k === 'all' ? null : el('span', { class: 'n ' + k }, n)
			]);
		}));
		var list = el('div', { class: 'ssc-list', on: { keydown: function (e) {
			if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') { return; }
			e.preventDefault();
			var i = shown.map(function (x) { return x.key; }).indexOf(selected) + (e.key === 'ArrowDown' ? 1 : -1);
			if (shown[i]) { select(shown[i].key, true); }
		} } });
		var group = null;
		shown.forEach(function (e) {
			var name = e.fix ? 'Suggested for ' + ui.speedCheck.page().label : kind(e.type)[0];
			if (name !== group) {
				group = name;
				var n = shown.filter(function (x) { return (x.fix ? 'fix' : kind(x.type)[0]) === (e.fix ? 'fix' : kind(e.type)[0]); }).length;
				list.appendChild(el('div', { class: 'ssc-group-head' }, [el('span', {}, name), el('span', {}, n + (e.fix ? ' not applied' : n === 1 ? ' rule' : ' rules'))]));
			}
			list.appendChild(el('button', { type: 'button', class: 'ssc-item' + (e.key === selected ? ' is-selected' : ''), 'data-key': e.key, 'aria-current': e.key === selected ? 'true' : null, on: { click: function () { select(e.key); } } }, [
				icon(e.fix ? 'spark' : kind(e.type)[1]), el('span', { class: 't', title: e.label }, e.label), tags(e)
			]));
		});
		if (!shown.length) { list.appendChild(el('p', { class: 'ssc-none' }, query ? 'Nothing matches "' + query + '".' : 'Nothing here.')); }
		return el('div', { class: 'ssc-rail' }, [
			el('div', { class: 'ssc-search' }, [icon('search', 16), search]),
			chips,
			list,
			el('div', { class: 'ssc-rail-foot' }, [
				el('button', { type: 'button', class: 'button', on: { click: function () { go('check'); } } }, 'Check a page'),
				el('button', { type: 'button', class: 'button', on: { click: function () { go('share'); } } }, 'Import or share'),
				el('button', { type: 'button', class: 'button', on: { click: function () { libFilter = 'all'; libSelected = '__create'; libPane = null; go('library'); } } }, '+ Create a rule')
			])
		]);
	}

	function select(key, focus) {
		selected = key;
		pane = 'overview';
		paint();
		if (focus) {
			var b = work.querySelector('.ssc-item.is-selected');
			if (b) { b.focus(); }
		}
	}

	/* ---------- The chosen item ---------- */

	function pager(shown, i, pick) {
		pick = pick || select;
		function step(d) { return function () { if (shown[i + d]) { pick(shown[i + d].key); } }; }
		return el('div', { class: 'ssc-pager' }, [
			el('span', {}, (i + 1) + ' of ' + shown.length),
			el('button', { type: 'button', 'aria-label': 'Previous', disabled: i <= 0, on: { click: step(-1) } }, icon('left', 16)),
			el('button', { type: 'button', 'aria-label': 'Next', disabled: i >= shown.length - 1, on: { click: step(1) } }, icon('right', 16))
		]);
	}

	function panes(list) {
		return el('div', { class: 'ssc-seg is-small', role: 'tablist' }, list.map(function (p) {
			return el('button', { type: 'button', role: 'tab', 'aria-selected': String(pane === p[0]), class: pane === p[0] ? 'is-active' : '', on: { click: function () { pane = p[0]; paint(); } } }, p[1]);
		}));
	}

	function facts(r, extra) {
		var raw = {};
		Object.keys(r).forEach(function (k) { if (['what', 'problem', 'where_text', 'where_note'].indexOf(k) < 0) { raw[k] = r[k]; } });
		var pairs = [['Kind', r.type.replace(/_/g, ' ')]].concat(r.what ? [['What it does', r.what]] : [], extra || []);
		if (detail(r)) { pairs.push(['Targets', el('code', {}, detail(r))]); }
		return [
			el('div', { class: 'ssc-facts' }, [].concat.apply([], pairs.map(function (p) { return [el('div', {}, p[0]), el('div', {}, p[1])]; }))),
			el('pre', { class: 'ssc-json' }, JSON.stringify(raw, null, 2))
		];
	}

	function failedBox(failed, rule) {
		if (!failed) { return null; }
		var parts = rule && ui.speedTry.splittable(rule);
		return box('warn', [
			el('b', {}, 'Failed on this site on ' + new Date(failed.at * 1000).toLocaleDateString() + '. '),
			failed.problem ? failed.problem + ' ' : '',
			el('a', { href: '#reports', on: { click: function (ev) { ev.preventDefault(); reportFocus = failed.report; go('reports'); } } }, 'See the report'),
			parts && !ui.speedTry.isRunning() ? el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button', on: { click: function () {
				ui.speedTry.findCulprit(rule, { pages: ui.speedCheck.pages(), reportId: failed.report });
			} } }, 'Find which part causes it')) : null
		]);
	}

	function ruleDetail(e, shown, i) {
		var r = e.rule, running = ui.speedTry.isRunning();
		var loggedInOnly = r.where && r.where.visitor === 'logged_in';
		var banner = {
			on: box('good', [el('b', {}, 'On for visitors. '), 'Turning it off undoes it straight away.']),
			testing: box('warn', [el('b', {}, 'Being tested. '), 'It undoes itself within 10 minutes unless you keep it.']),
			off: box('info', [el('b', {}, 'Off. '), 'Visitors are not affected. Test it first to see the difference on real pages.'])
		}[e.status];
		var body;
		if (pane === 'where') {
			body = whereEditor(r, function () { pane = 'overview'; paint(); });
		} else if (pane === 'details') {
			body = el('div', {}, facts(r, [['Where', r.where_text], ['Rule ID', el('code', {}, r.id)]]));
		} else {
			var choice = el('div', { class: 'cmp-row cmp-choice' }, [false, true].map(function (on) {
				var id = 'ssc-' + r.id + '-' + (on ? 'on' : 'off');
				var chosen = !!r.enabled === on;
				return el('div', { class: 'cmp-cell' + (chosen ? ' is-chosen' : ''), on: { click: function (ev) {
					if (ev.target.tagName !== 'INPUT' && ev.target.tagName !== 'LABEL') { document.getElementById(id).click(); }
				} } }, [
					el('input', { type: 'radio', name: 'ssc-switch-' + r.id, id: id, checked: chosen, disabled: running || trial, on: { change: function () { setOn(r, on, choice); } } }),
					el('label', { for: id }, on ? 'On' : 'Off'),
					chosen ? el('span', { class: 'chosen' }, 'Selected') : null
				]);
			}));
			body = el('div', {}, [
				compare(r, 'Where: ' + r.where_text, choice),
				el('p', { class: 'muted', style: 'margin-top:10px' }, '"On" applies the rule straight away with no checks. "Test first" checks real pages before visitors get it.')
			]);
		}
		return el('div', { class: 'ssc-detail' }, [
			el('div', { class: 'ssc-crumb' }, 'Speed rules / ' + kind(r.type)[0]),
			el('div', { class: 'ssc-title-row' }, [el('h2', {}, r.label), pager(shown, i)]),
			banner,
			failedBox(r.failed, r),
			r.problem ? box('bad', [el('b', {}, 'Problem. '), r.problem]) : null,
			r.where_note ? box('warn', r.where_note) : null,
			panes([['overview', 'Overview'], ['where', 'Where it applies'], ['details', 'Technical details']]),
			body,
			pane === 'where' ? null : el('div', { class: 'ssc-detail-actions' }, [
				!r.enabled && !trial && !loggedInOnly ? el('button', { type: 'button', class: 'button button-primary', disabled: running, on: { click: function () { testRule(r); } } }, 'Test first') : null,
				el('span', { class: 'spacer' }),
				el('button', { type: 'button', class: 'button-link button-link-delete', disabled: running, on: { click: function () { remove(r); } } }, 'Remove rule')
			])
		]);
	}

	function fixDetail(e, shown, i) {
		var f = e.fix, low = f.level === 'low', busy = ui.speedTry.isRunning();
		var page = ui.speedCheck.page();
		var body = pane === 'details'
			? el('div', {}, facts(f.rule, [['Found on', page.label], ['Risk', low ? 'Low' : 'Compare before turning on']]))
			: compare(f.rule, f.rule.where && f.rule.where.device === 'phone' ? 'Where: phones only' : 'Where: every page, until you narrow it');
		return el('div', { class: 'ssc-detail' }, [
			el('div', { class: 'ssc-crumb' }, 'Suggested / ' + page.label),
			el('div', { class: 'ssc-title-row' }, [el('h2', {}, f.title), pager(shown, i)]),
			box('info', [el('b', {}, 'Suggested, not applied yet. '), 'The page check found this. It becomes a rule, and shows as On, only after you test it and turn it on. Nothing changes for visitors until then.']),
			failedBox(f.failed, f.rule),
			el('p', {}, [f.why, ' ', el('span', { class: 'ssc-tag ' + (low ? 'on' : 'testing') }, low ? 'low risk' : 'compare first')]),
			panes([['overview', 'Overview'], ['details', 'Technical details']]),
			body,
			el('div', { class: 'ssc-detail-actions' }, [
				el('button', { type: 'button', class: 'button button-primary', disabled: busy || trial, on: { click: function () { tryFix(f); } } }, low ? 'Apply' : 'Test and compare'),
				el('span', { class: 'muted' }, low ? 'Tested on real pages first. It undoes itself if a page gets worse.' : 'Shows pages with and without it, then you choose.')
			])
		]);
	}

	function emptyState() {
		return el('div', { class: 'ssc-work', style: 'display:block' }, el('div', { class: 'ssc-empty' }, [
			icon('gauge', 28),
			el('h2', {}, 'No speed rules yet'),
			el('p', {}, 'Check a page to find fixes for it. Each fix is tested on real pages before your visitors get it.'),
			el('div', { class: 'toolbar' }, [
				el('button', { type: 'button', class: 'button button-primary', on: { click: function () { go('check'); } } }, 'Check a page'),
				el('button', { type: 'button', class: 'button', on: { click: function () { go('share'); } } }, 'Import rules')
			])
		]));
	}

	function workbench() {
		if (rules === null) {
			return loadError ? box('bad', [loadError + ' ', el('button', { type: 'button', class: 'button', on: { click: function () { load(); } } }, 'Try again')]) : el('p', { class: 'ssc-loading' }, 'Loading rules…');
		}
		var all = ordered(entries());
		if (!all.length) { return emptyState(); }
		var shown = visible(all);
		var keys = shown.map(function (e) { return e.key; });
		if (keys.indexOf(selected) < 0) { selected = keys[0] || null; pane = 'overview'; }
		var i = keys.indexOf(selected);
		var right = i < 0 ? el('div', { class: 'ssc-detail' }, el('p', { class: 'muted' }, 'Nothing matches this filter.'))
			: shown[i].fix ? fixDetail(shown[i], shown, i) : ruleDetail(shown[i], shown, i);
		return el('div', { class: 'ssc-work' }, [rail(all, shown), right]);
	}

	/* ---------- Actions ---------- */

	function setOn(r, on, choice) {
		if (ui.speedTry.isRunning() || !!r.enabled === on) { return; }
		choice.classList.add('is-busy');
		api('speed/toggle', 'POST', { id: r.id, enabled: on }).then(function (d) {
			keep(d);
			render(box('good', (on ? 'Turned on: ' : 'Turned off: ') + r.label + '. ' + cleared(d.cleared)));
		}).catch(fail);
	}

	function remove(r) {
		if (ui.speedTry.isRunning()) { return; }
		if (window.confirm('Remove this rule? You can add it back by importing it again.')) {
			api('speed/delete', 'POST', { id: r.id }).then(function (d) { keep(d); render(box('good', 'Rule removed. ' + cleared(d.cleared))); }).catch(fail);
		}
	}

	/* Tests on pages the rule may apply to, as the device it is for. */
	function testRule(r) {
		api('speed/test-pages', 'POST', { ids: [r.id], chosen: ui.speedCheck.chosen() }).then(function (t) {
			if (!t.pages.length) { render(box('bad', t.reason)); return; }
			ui.speedTry.test({ ids: [r.id], rules: [r], label: r.label, pages: t.pages, device: t.device });
		}).catch(fail);
	}

	function tryFix(f) {
		ui.speedTry.tryRules([f.rule], { label: f.title, auto: f.level === 'low', pages: ui.speedCheck.pages() }).catch(fail);
	}

	/* A fix tried from anywhere on this tab becomes the chosen rule, so the result is in view when the test ends. */
	ui.onRulesAdded = function (ids) {
		if (ids && ids.length) { selected = ids[0]; filter = 'all'; query = ''; pane = 'overview'; view = 'rules'; }
	};

	/* ---------- Where a rule applies. Nothing ticked and nothing typed means everywhere. ---------- */

	function whereEditor(r, done) {
		var w = r.where || { types: [], include: [], exclude: [], device: 'all', visitor: 'all' };
		var ticks = types.map(function (t) {
			var c = el('input', { type: 'checkbox', checked: w.types.indexOf(t.value) >= 0 });
			c.dataset.value = t.value;
			return el('label', { class: 'where-type' }, [c, ' ' + t.label]);
		});
		var include = el('textarea', { rows: 2, class: 'rules-json', placeholder: '/services/*' });
		include.value = w.include.join('\n');
		var exclude = el('textarea', { rows: 2, class: 'rules-json', placeholder: '/checkout/*' });
		exclude.value = w.exclude.join('\n');
		function pick(values, current) {
			var s = el('select', {}, values.map(function (v) { return el('option', { value: v[0] }, v[1]); }));
			s.value = current;
			return s;
		}
		var device = pick([['all', 'All devices'], ['phone', 'Phones only'], ['desktop', 'Desktop only']], w.device);
		var visitor = pick([['all', 'Everyone'], ['logged_out', 'Logged-out visitors only'], ['logged_in', 'Logged-in users only']], w.visitor);
		var msg = el('div', {});
		var locked = ui.speedTry.isRunning() || trial;
		return el('div', { class: 'where-editor' }, [
			el('p', {}, [el('b', {}, 'Now: '), r.where_text]),
			el('p', {}, el('b', {}, 'Page types')),
			el('p', { class: 'muted' }, 'Tick none to apply on every page type.'),
			el('div', { class: 'where-types' }, ticks),
			el('p', {}, [el('b', {}, 'Only at these addresses'), el('span', { class: 'muted' }, ' One per line. * matches anything, so /services/* covers every page under /services/. Leave empty for all.')]),
			include,
			el('p', {}, [el('b', {}, 'Never at these addresses'), el('span', { class: 'muted' }, ' For example /checkout/* or /contact/.')]),
			exclude,
			el('div', { class: 'toolbar' }, [el('label', {}, ['Device: ', device]), el('label', {}, ['Visitor: ', visitor])]),
			msg,
			locked ? box('warn', 'Finish the running test before changing where a rule applies.') : null,
			el('div', { class: 'toolbar' }, [
				el('button', { type: 'button', class: 'button button-primary', disabled: locked, on: { click: function () {
					var where = {
						types: ticks.map(function (l) { return l.firstChild; }).filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.value; }),
						include: lines(include.value), exclude: lines(exclude.value), device: device.value, visitor: visitor.value
					};
					api('speed/where', 'POST', { id: r.id, where: where }).then(function (d) {
						keep(d);
						pane = 'overview';
						render(box('good', 'Saved where "' + r.label + '" applies. ' + (r.enabled ? cleared(d.cleared) : '')));
					}).catch(function (e) { msg.textContent = ''; msg.appendChild(box('bad', e.message)); });
				} } }, 'Save'),
				el('button', { type: 'button', class: 'button', on: { click: done } }, 'Cancel')
			])
		]);
	}

	/* ---------- Other speed plugins, and a test left running ---------- */

	function othersBox() {
		if (!others.length) { return null; }
		return el('div', { class: 'card', style: 'margin-top:16px' }, [
			el('h2', {}, 'Other speed plugins on this site'),
			el('ul', { class: 'list' }, others.map(function (p) {
				return el('li', {}, p.name + ': ' + (p.does.length ? p.does.join(', ') : p.known ? 'none of the jobs these rules do' : 'its settings could not be read, so check them for overlap yourself') + '.');
			})),
			overlaps.length ? box('warn', [el('b', {}, 'Possible conflicts:'), el('ul', { class: 'list' }, overlaps.map(function (o) { return el('li', {}, o); }))]) : null
		]);
	}

	/* A test left unfinished, say by a closed tab. It undoes itself in minutes if nobody decides. */
	function trialBox() {
		if (!trial || ui.speedTry.isRunning()) { return null; }
		function act(path, msg) { api(path, 'POST').then(function () { load(box('good', msg)); ui.speedCheck.refresh(); }).catch(fail); }
		return box('warn', [
			el('b', {}, 'A speed test did not finish, so its change is on for now. '),
			'It will undo itself within 10 minutes unless you keep it.',
			el('div', { class: 'toolbar' }, [
				el('button', { type: 'button', class: 'button', on: { click: function () { act('speed/undo', 'The change was undone.'); } } }, 'Undo now'),
				el('button', { type: 'button', class: 'button', on: { click: function () { act('speed/keep', 'The change was kept.'); } } }, 'Keep it')
			])
		]);
	}

	/* ---------- Rules as a file for another site. Nothing is saved until the check has been read and accepted. ---------- */

	function profileCard() {
		var text = el('textarea', { class: 'rules-json', rows: 6, spellcheck: 'false', placeholder: 'Choose a profile file, or paste its contents here.' });
		var file = el('input', { type: 'file', accept: '.json,application/json', on: { change: function () {
			var f = file.files[0];
			if (!f) { return; }
			var reader = new FileReader();
			reader.onload = function () { text.value = String(reader.result); };
			reader.readAsText(f);
		} } });
		var out = el('div', {});
		function check() {
			var data;
			try { data = JSON.parse(text.value); } catch (e) { out.textContent = ''; out.appendChild(box('bad', 'That is not valid JSON: ' + e.message)); return; }
			api('speed/profile-check', 'POST', { profile: data }).then(function (d) { review(data, d.rows); }).catch(function (e) {
				out.textContent = '';
				out.appendChild(box('bad', e.message));
			});
		}
		function review(data, rows) {
			var bad = rows.filter(function (r) { return r.status === 'invalid'; }).length;
			var keepOn = el('input', { type: 'checkbox' });
			var words = { 'new': 'New', replace: 'Replaces a rule', invalid: 'Not valid' };
			out.textContent = '';
			out.appendChild(el('div', { class: 'scroll section' }, el('table', { class: 'widefat striped data' }, [
				el('thead', {}, el('tr', {}, [el('th', {}, 'Rule'), el('th', {}, 'Here')])),
				el('tbody', {}, rows.map(function (r) {
					return el('tr', {}, [
						el('td', {}, [r.label || '(no name)', r.what ? el('div', { class: 'sub' }, r.what) : null,
							r.error ? el('div', { class: 'sub problem' }, r.error) : null].concat(r.warnings.map(function (w) { return el('div', { class: 'sub problem' }, w); }))),
						el('td', {}, el('span', { class: 'pill ' + (r.status === 'invalid' ? 'poor' : 'state') }, words[r.status]))
					]);
				}))
			])));
			if (bad) {
				out.appendChild(box('bad', 'Nothing can be imported until the rule(s) marked "Not valid" are fixed. Nothing was changed.'));
				return;
			}
			out.appendChild(el('p', {}, el('label', {}, [keepOn, ' Also turn on rules the file marks as on, without testing them here'])));
			out.appendChild(el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button button-primary', on: { click: function () {
				api('speed/profile-import', 'POST', { profile: data, keep_on: keepOn.checked }).then(function (d) {
					setRules(d.rules);
					setView('rules');
					filter = 'all';
					render(box('good', d.imported + ' rule(s) imported' + (keepOn.checked ? '.' : ', all off. Use "Test first" to try each one on this site.')));
				}).catch(function (e) { out.appendChild(box('bad', e.message)); });
			} } }, 'Import ' + rows.length + ' rule(s)')));
		}
		function download() {
			api('speed/profile').then(function (profile) {
				var link = el('a', {
					href: URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' })),
					download: 'speed-profile-' + location.hostname + '-' + new Date().toISOString().slice(0, 10) + '.json'
				});
				document.body.appendChild(link);
				link.click();
				link.remove();
				setTimeout(function () { URL.revokeObjectURL(link.href); }, 2000);
			}).catch(fail);
		}
		var has = rules && rules.length;
		return el('div', {}, [
			el('div', { class: 'card' }, [
				el('h2', {}, 'Share these rules'),
				el('p', { class: 'muted' }, has ? 'Download this site\'s ' + rules.length + ' rule(s) as a profile file, then import it on another site.' : 'This site has no rules to share yet.'),
				has ? el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button', on: { click: download } }, 'Download profile')) : null
			]),
			el('div', { class: 'card' }, [
				el('h2', {}, 'Import a profile'),
				el('p', { class: 'muted' }, 'You see what a profile would do here before anything changes, and imported rules start off.'),
				el('p', {}, file),
				text,
				el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button', on: { click: check } }, 'Check profile')),
				out
			])
		]);
	}

	/* ---------- Rule history: every change is a numbered version that can be put back ---------- */

	function when(ts) {
		return new Date(ts * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	}

	function ago(ts) {
		var s = Math.max(0, Date.now() / 1000 - ts);
		if (s < 60) { return 'just now'; }
		if (s < 3600) { return Math.round(s / 60) + ' min ago'; }
		if (s < 86400) { return Math.round(s / 3600) + ' h ago'; }
		var days = Math.round(s / 86400);
		return days + (days === 1 ? ' day ago' : ' days ago');
	}

	function restoreVersion(v) {
		if (ui.speedTry.isRunning() || trial) { return; }
		var on = v.rules.filter(function (r) { return r.enabled; }).length;
		if (!window.confirm('Restore version ' + v.id + '? Every speed rule goes back to how it was then: ' + v.rules.length + ' rule(s), ' + on + ' on. The restore is recorded too, so you can go back again.')) { return; }
		api('speed/history-restore', 'POST', { version: v.id }).then(function (d) {
			keep(d);
			setView('rules');
			filter = 'all';
			selected = null;
			render(box('good', 'Restored version ' + v.id + '. ' + cleared(d.cleared)));
		}).catch(fail);
	}

	function versionRow(v) {
		var on = v.rules.filter(function (r) { return r.enabled; }).length;
		var locked = ui.speedTry.isRunning() || trial;
		return el('div', { class: 'ssc-version-row' + (v.current ? ' is-current' : '') }, [
			el('div', { class: 'ssc-version-no' }, '#' + v.id),
			el('div', { class: 'ssc-version-main' }, [
				el('div', { class: 'ssc-version-note' }, [el('span', {}, v.note), v.current ? el('span', { class: 'ssc-tag on' }, 'Current') : null]),
				el('div', { class: 'ssc-version-meta muted' }, [v.by ? v.by + ' · ' : '', el('span', { title: when(v.at) }, ago(v.at)), ' · ' + when(v.at)]),
				el('details', { class: 'ssc-version-rules' }, [
					el('summary', {}, v.rules.length + ' rule' + (v.rules.length === 1 ? '' : 's') + ', ' + on + ' on'),
					v.rules.length ? el('ul', {}, v.rules.map(function (r) {
						return el('li', {}, [el('span', { class: 'ssc-tag ' + (r.enabled ? 'on' : 'off') }, r.enabled ? 'On' : 'Off'), ' ', r.label]);
					})) : el('p', { class: 'muted' }, 'No rules.')
				])
			]),
			v.current ? el('span', {}) : el('button', { type: 'button', class: 'button', disabled: locked, title: locked ? 'Finish the running test first' : null, on: { click: function () { restoreVersion(v); } } }, 'Restore')
		]);
	}

	function historyView() {
		var host = el('div', { class: 'card' }, el('p', { class: 'ssc-loading' }, 'Loading history…'));
		api('speed/history').then(function (d) {
			host.textContent = '';
			host.appendChild(el('h2', {}, 'Rule history'));
			host.appendChild(el('p', { class: 'muted' }, 'Every change to the speed rules, newest first, with who made it. Restoring a version sets every rule back exactly as it was then, on or off, and the restore is recorded here too. The last ' + d.keep + ' versions are kept.'));
			host.appendChild(d.versions.length ? el('div', { class: 'ssc-versions' }, d.versions.map(versionRow))
				: box('info', 'No changes yet. From now on, every change to the speed rules is kept here.'));
		}).catch(function (e) {
			host.textContent = '';
			host.appendChild(box('bad', e.message));
		});
		return host;
	}

	/* ---------- The library: every rule the plugin knows, and what each means for this site ---------- */

	var lib = null, libLoading = false, libError = '', libFilter = null, libSelected = null, libPane = null;
	var LIB_WORDS = { on: 'On', off: 'Off', suggested: 'Suggested', manual: 'Your files', optional: 'Optional', not_needed: 'Not needed', other: 'Another plugin', unavailable: 'Not for this site', unchecked: 'Not checked' };
	var LIB_TAGS = { on: 'on', off: 'off', suggested: 'suggested', manual: 'manual', optional: 'optional', not_needed: 'muted', other: 'muted', unavailable: 'muted', unchecked: 'muted' };
	var LIB_ICONS = { 'Fonts and images': 'image', 'Stylesheets and scripts': 'code', 'Delivery and CDN': 'globe', 'Page and navigation': 'gauge', 'Videos and embeds': 'play', 'Clean-ups': 'puzzle' };
	var FITS = ['on', 'off', 'suggested', 'manual'];
	var STATES = { blocking: 'blocks first paint', during_load: 'runs while the page loads', deferred: 'deferred', delayed: 'waits for the visitor', conditional: 'some screens only' };
	var HANDLE = /^[A-Za-z0-9_.-]{1,100}$/;

	function loadLibrary() {
		if (libLoading) { return; }
		libLoading = true;
		api('speed/library').then(function (d) {
			lib = d;
			libError = '';
		}).catch(function (e) { libError = e.message; }).then(function () {
			libLoading = false;
			paintViews();
			if (view === 'library' && !ui.speedTry.isRunning()) { paint(); }
		});
	}

	function fits(it) { return FITS.indexOf(it.status) >= 0; }

	var LIB_FILTERS = {
		fits: ['Fits this site', fits],
		optional: ['Optional', function (it) { return it.status === 'optional'; }],
		all: ['All', function () { return true; }]
	};

	function libShown() {
		var all = lib.items;
		if (!libFilter) { libFilter = all.some(fits) ? 'fits' : 'all'; }
		var list = all.filter(LIB_FILTERS[libFilter][1]);
		// Grouped in the library's own order, so the list and the pager agree.
		return [].concat.apply([], lib.groups.map(function (g) { return list.filter(function (it) { return it.group === g; }); }));
	}

	function libSelect(key, paneName) { libSelected = key; libPane = paneName || null; paint(); }

	function libRail(shown) {
		var all = lib.items;
		var low = all.filter(function (it) { return it.status === 'suggested' && it.risk === 'low'; });
		var chips = el('div', { class: 'ssc-chips', role: 'tablist' }, Object.keys(LIB_FILTERS).map(function (k) {
			return el('button', { type: 'button', role: 'tab', 'aria-selected': String(libFilter === k), class: libFilter === k ? 'is-active' : '', on: { click: function () { libFilter = k; paint(); } } }, [LIB_FILTERS[k][0], el('span', { class: 'n' }, all.filter(LIB_FILTERS[k][1]).length)]);
		}));
		var list = el('div', { class: 'ssc-list' }), group = null;
		shown.forEach(function (it) {
			if (it.group !== group) {
				group = it.group;
				var count = shown.filter(function (x) { return x.group === group; }).length;
				list.appendChild(el('div', { class: 'ssc-group-head' }, [el('span', {}, group), el('span', {}, count + (count === 1 ? ' rule' : ' rules'))]));
			}
			list.appendChild(el('button', { type: 'button', class: 'ssc-item' + (it.key === libSelected ? ' is-selected' : ''), 'aria-current': it.key === libSelected ? 'true' : null, on: { click: function () { libSelect(it.key); } } }, [
				icon(LIB_ICONS[it.group] || 'gauge'), el('span', { class: 't', title: it.name }, it.name), el('span', { class: 'tags' }, el('span', { class: 'ssc-tag ' + LIB_TAGS[it.status] }, LIB_WORDS[it.status]))
			]));
		});
		if (!shown.length) { list.appendChild(el('p', { class: 'ssc-none' }, 'Nothing here yet. Check a page, or look through all of them.')); }
		if (libFilter === 'all') {
			list.appendChild(el('div', { class: 'ssc-group-head' }, [el('span', {}, 'Not offered, and why'), el('span', {}, lib.not_offered.length + ' tricks')]));
			lib.not_offered.forEach(function (n, i) {
				var key = 'no:' + i;
				list.appendChild(el('button', { type: 'button', class: 'ssc-item' + (key === libSelected ? ' is-selected' : ''), on: { click: function () { libSelect(key); } } }, [icon('info'), el('span', { class: 't' }, n.name), el('span', { class: 'tags' }, el('span', { class: 'ssc-tag muted' }, 'Not offered'))]));
			});
		}
		var busy = ui.speedTry.isRunning() || trial;
		return el('div', { class: 'ssc-rail' }, [
			el('div', { class: 'toolbar', style: 'margin-top:0' }, el('button', { type: 'button', class: 'button' + (libSelected === '__create' ? ' button-primary' : ''), on: { click: function () { libSelect('__create'); } } }, '+ Create your own rule')),
			chips,
			// A basket only for low-risk fixes: tested together, a riskier one would hide which rule broke a page.
			low.length > 1 ? el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button button-primary', disabled: busy, on: { click: function () {
				ui.speedTry.tryRules(low.map(function (it) { return it.fix.rule; }), { label: low.length + ' low-risk fixes', auto: true, pages: ui.speedCheck.pages() }).catch(fail);
			} } }, 'Test all ' + low.length + ' low-risk fixes')) : null,
			list,
			el('div', { class: 'ssc-rail-foot' }, [
				el('p', { class: 'muted', style: 'margin:0 0 6px;width:100%' }, lib.checked.length ? 'Based on ' + lib.checked.length + ' checked page' + (lib.checked.length === 1 ? '' : 's') + ': ' + lib.checked.join(', ') + '.' : 'No page checked yet.'),
				el('button', { type: 'button', class: 'button', on: { click: function () { go('check'); } } }, lib.checked.length ? 'Check another page' : 'Check a page')
			])
		]);
	}

	function libBanner(it) {
		var names = it.rules.map(function (r) { return r.label; }).join(', ');
		switch (it.status) {
			case 'on': return box('good', [el('b', {}, 'On. '), 'Saved as: ' + names + '.']);
			case 'off': return box('info', [el('b', {}, 'Saved, but off. '), names + '. Test it from Rules before turning it on.']);
			case 'suggested': return box('info', [el('b', {}, 'Suggested for this site. '), 'Found on: ' + it.found_on.join(', ') + '. Nothing changes for visitors until you test it and turn it on.']);
			case 'manual': return box('info', [el('b', {}, 'You can set this up. '), 'It isn\'t suggested by itself, but the pages checked have files it could work on. Pick them under "Set up", then test.']);
			case 'optional': return box('info', [el('b', {}, 'Optional. '), it.note]);
			case 'other': return box('warn', [el('b', {}, 'Done by another plugin. '), it.note]);
			case 'unavailable': return box('', [el('b', {}, 'Not for this site. '), it.note]);
			case 'unchecked': return box('info', [el('b', {}, 'Not known yet. '), 'Check a page to find out whether this fits your site.']);
			default: return box('', [el('b', {}, 'Not needed here. '), it.note + ' ' + it.when]);
		}
	}

	function learn(it) {
		var rows = [
			['What it does', it.what],
			['When it\'s suggested', it.when],
			['What can go wrong', it.wrong],
			['How to check it worked', it.check],
			['Risk', it.risk === 'low' ? 'Low. One click tests it on real pages, and it stays on only if nothing got worse.' : 'Compare first. The test shows both versions, and you decide.']
		].concat((it.known || []).map(function (k) { return ['Known from reports', [k.note, el('span', { class: 'muted', style: 'display:block;font-size:12px;margin-top:4px' }, k.from)]]; }));
		return el('div', { class: 'ssc-facts' }, [].concat.apply([], rows.map(function (r) { return [el('div', {}, r[0]), el('div', {}, r[1])]; })));
	}

	function pickMeta(p) {
		var bits = [];
		if (p.owner) { bits.push(p.owner); }
		if (p.bytes) { bits.push(ui.size(p.bytes)); }
		if (p.state) { bits.push(STATES[p.state] || p.state); }
		bits.push(p.pages.length ? 'seen on ' + p.pages.join(', ') : 'not seen on the pages checked');
		return bits.join(' · ');
	}

	/*
	 * Tries a rule made here. One limited to some pages is tested on checked pages it applies to; if none
	 * fits, it stays saved, off, for when such a page has been checked.
	 */
	function tryCustom(rule, out) {
		if (!rule.where) {
			ui.speedTry.tryRules([rule], { label: rule.label, auto: false, pages: ui.speedCheck.pages() }).catch(function (e) { out.textContent = ''; out.appendChild(box('bad', e.message)); });
			return;
		}
		api('speed/import', 'POST', { rules: [rule], from: 'library' }).then(function (d) {
			setRules(d.rules);
			return api('speed/test-pages', 'POST', { ids: d.ids, chosen: ui.speedCheck.chosen() }).then(function (t) {
				if (!t.pages.length) {
					selected = d.ids[0];
					setView('rules');
					render(box('warn', 'Saved, switched off: ' + rule.label + '. ' + t.reason));
					return;
				}
				if (ui.onRulesAdded) { ui.onRulesAdded(d.ids); }
				ui.speedTry.test({ ids: d.ids, created: d.created, rules: [rule], label: rule.label, pages: t.pages, device: t.device });
			});
		}).catch(function (e) { out.textContent = ''; out.appendChild(box('bad', e.message)); });
	}

	/* What you choose for a rule: picked from what the page checks found, or typed, then checked here and again on the server. */
	function setup(it) {
		var need = it.needs, warn = el('div', {}), out = el('div', {}), parts = [], read;
		var run = el('button', { type: 'button', class: 'button button-primary', on: { click: start } }, 'Test and compare');
		var listNeed = { fonts: 1, image: 1, styles: 1, scripts: 1, scripts_defer: 1, unload: 1, origins: 1, trackers: 1 }[need];
		var chosen = {}, inputs = [], typed = null, kindSel = null, pages = null, path = null;
		var picks = it.picks;
		function key(p) { return p.handle || p.file || p.origin || p.tracker; }
		// Trackers the checks found start ticked; the rest are there to choose.
		if (need === 'trackers') { picks.forEach(function (p) { if (p.pages.length) { chosen[p.tracker] = true; } }); }
		if (need === 'unload') {
			kindSel = el('select', { 'aria-label': 'Kind of file', on: { change: function () { chosen = {}; drawPicks(); refresh(); } } }, [el('option', { value: 'css' }, 'Stylesheet'), el('option', { value: 'js' }, 'Script')]);
			parts.push(el('p', {}, el('label', {}, ['Kind of file: ', kindSel])));
		}
		var pickHost = el('div', {});
		function drawPicks() {
			pickHost.textContent = '';
			inputs = [];
			var shown = pool();
			if (!listNeed) { return; }
			if (!shown.length) {
				pickHost.appendChild(box('info', need === 'fonts' ? 'No font files from your uploads folder on the pages checked. Fonts from Google or the theme folder can\'t be preloaded by this rule.' : 'Nothing to pick on the pages checked. Type it below, or check another page first.'));
				return;
			}
			pickHost.appendChild(el('div', { class: 'ssc-opts' }, shown.map(function (p) {
				var k = key(p);
				var input = el('input', { type: need === 'image' ? 'radio' : 'checkbox', name: 'ssc-pick-' + it.key, checked: !!chosen[k], on: { change: function (e) {
					if (need === 'image') { chosen = {}; if (path) { path.value = ''; } }
					chosen[k] = e.target.checked;
					refresh();
				} } });
				inputs.push(input);
				return el('label', { class: 'ssc-opt' }, [input, el('span', {}, [
					el('b', { class: 'ssc-mono' }, p.label),
					el('span', { class: 'muted' }, pickMeta(p)),
					p.caution ? el('span', { class: 'ssc-opt-note' }, p.caution) : null,
					p.note ? el('span', { class: 'ssc-opt-note' }, p.note) : null
				]), el('span', {})]);
			})));
		}
		var intro = {
			fonts: 'Font files from your uploads folder that the pages checked use. You can also type a path inside uploads.',
			image: 'Background images found at the top of the pages checked, or a path inside your uploads folder.',
			styles: 'Stylesheets that block the first paint on the pages checked.',
			scripts: 'Scripts on the pages checked.',
			scripts_defer: 'Scripts that hold up the page on the pages checked.',
			unload: 'Files on the pages checked. Choose where they aren\'t needed below.',
			origins: 'Other sites the pages checked load files from.',
			trackers: 'Analytics and tracking to hold back until a visitor interacts. The ones found on the pages checked are ticked.',
			cdn: 'Your CDN\'s address. It must copy this site\'s files from ' + location.origin + ' (a "pull zone").',
			selector: 'Which sections to lazy-render, as a CSS selector.',
			speculation: 'When to start, and how much to load.'
		}[need];
		parts.unshift(el('p', { class: 'muted', style: 'margin-top:0' }, intro));
		parts.push(pickHost);
		drawPicks();
		if (need === 'image') {
			path = el('input', { type: 'text', class: 'regular-text', placeholder: '2026/05/hero.webp', 'aria-label': 'Image path inside uploads', on: { input: function () {
				chosen = {};
				inputs.forEach(function (i) { i.checked = false; });
				refresh();
			} } });
			parts.push(el('p', {}, el('label', {}, ['Or a path inside uploads: ', path])));
		}
		if ({ fonts: 1, styles: 1, scripts: 1, scripts_defer: 1, unload: 1, origins: 1 }[need]) {
			typed = el('textarea', { class: 'rules-json', rows: 2, placeholder: need === 'origins' ? 'https://fonts.gstatic.com' : need === 'fonts' ? '2026/05/font.woff2' : 'handle-name', on: { input: refresh } });
			parts.push(el('p', {}, [el('b', {}, need === 'origins' ? 'Or type sites' : need === 'fonts' ? 'Or type font paths' : 'Or type names'), el('span', { class: 'muted' }, need === 'origins' ? ' One per line.' : need === 'fonts' ? ' Inside uploads, one per line.' : ' The WordPress handle, one per line. Names not seen on the pages checked may be loaded elsewhere, or spelled wrong.')]));
			parts.push(typed);
		}
		if (need === 'unload') {
			pages = el('textarea', { class: 'rules-json', rows: 2, placeholder: '/contact/\n/blog/*', on: { input: refresh } });
			parts.push(el('p', {}, [el('b', {}, 'Where it isn\'t needed'), el('span', { class: 'muted' }, ' Addresses, one per line; * matches anything. Leave empty for every page. You can also choose page types later under "Where it applies".')]));
			parts.push(pages);
		}
		var cdnUrl = null, cdnTypes = {};
		if (need === 'cdn') {
			cdnUrl = el('input', { type: 'text', class: 'regular-text', placeholder: 'https://cdn.example.com', 'aria-label': 'CDN address', on: { input: refresh } });
			parts.push(el('p', {}, el('label', {}, ['CDN address: ', cdnUrl])));
			parts.push(el('div', { class: 'ssc-opts' }, [['css', 'Stylesheets', true], ['js', 'Scripts', true], ['images', 'Images', true], ['fonts', 'Fonts', false]].map(function (t) {
				cdnTypes[t[0]] = t[2];
				return el('label', { class: 'ssc-opt' }, [el('input', { type: 'checkbox', checked: t[2], on: { change: function (e) { cdnTypes[t[0]] = e.target.checked; refresh(); } } }), el('span', {}, [el('b', {}, t[1]), t[0] === 'fonts' ? el('span', { class: 'ssc-opt-note' }, 'Only if your CDN allows other sites to use its files (CORS headers). Otherwise fonts fail to load.') : null]), el('span', {})]);
			})));
		}
		var selector = null, height = null;
		if (need === 'selector') {
			selector = el('input', { type: 'text', class: 'regular-text ssc-mono', value: '#brx-content > .brxe-section:nth-of-type(n+3)', 'aria-label': 'CSS selector', on: { input: refresh } });
			height = el('input', { type: 'number', min: 100, max: 3000, value: 800, style: 'width:90px', 'aria-label': 'Estimated height in pixels', on: { input: refresh } });
			parts.push(el('div', { class: 'toolbar' }, [['#brx-content > .brxe-section:nth-of-type(n+3)', 'Bricks: sections after the second'], ['main > section:nth-of-type(n+3)', 'Any theme: sections after the second']].map(function (pr) {
				return el('button', { type: 'button', class: 'button', on: { click: function () { selector.value = pr[0]; refresh(); } } }, pr[1]);
			})));
			parts.push(el('p', {}, el('label', {}, ['Selector: ', selector])));
			parts.push(el('p', {}, el('label', {}, ['Estimated section height: ', height, ' px']), el('span', { class: 'muted' }, ' A placeholder until a section is first drawn.')));
		}
		var mode = 'prefetch', eager = 'moderate';
		if (need === 'speculation') {
			function radios(name, opts, current, set) {
				return el('div', { class: 'ssc-choices' }, opts.map(function (o) {
					var r = el('input', { type: 'radio', name: 'ssc-' + name, value: o[0], checked: current === o[0], on: { change: function () { set(o[0]); } } });
					return el('label', { class: 'ssc-choice' }, [r, el('span', {}, [el('b', {}, o[1]), el('span', { class: 'muted' }, o[2])])]);
				}));
			}
			parts.push(el('p', {}, el('b', {}, 'When to start')));
			parts.push(radios('eager', [['moderate', 'On hover', 'When the pointer rests on a link, or a finger touches it.'], ['conservative', 'On press', 'When a link is pressed, a moment before the click finishes.']], eager, function (v) { eager = v; }));
			parts.push(el('p', {}, el('b', {}, 'How much to load')));
			parts.push(radios('mode', [['prefetch', 'Download the page', 'Safer: scripts only run when the page is opened.'], ['prerender', 'Fully prepare it', 'Opens instantly, but runs its scripts early, so analytics may count visits that never happen.']], mode, function (v) { mode = v; }));
		}
		function picked() { return Object.keys(chosen).filter(function (k) { return chosen[k]; }); }
		function targets() {
			return picked().concat(typed ? lines(typed.value) : []).filter(function (x, i, a) { return a.indexOf(x) === i; });
		}
		/* What the checks found of the kind being chosen. */
		function pool() { return kindSel ? picks.filter(function (p) { return p.kind === kindSel.value; }) : picks; }
		function invalid(list) {
			return list.filter(function (x) {
				if (need === 'origins') { return !/^https?:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(x); }
				if (need === 'fonts') { return !/^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*\.woff2?$/.test(x); }
				return !HANDLE.test(x);
			});
		}
		function refresh() {
			var t = listNeed ? targets() : [];
			var ok = true;
			warn.textContent = '';
			if (listNeed && need !== 'image') {
				var bad = invalid(t);
				if (bad.length) { ok = false; warn.appendChild(box('bad', 'Not valid: ' + bad.join(', ') + (need === 'origins' ? '. Use an address such as https://fonts.gstatic.com.' : need === 'fonts' ? '. Use a .woff2 path inside uploads.' : '. Use the handle, such as contact-form-7.'))); }
				var seen = pool().map(key);
				var unseen = t.filter(function (x) { return seen.indexOf(x) < 0 && bad.indexOf(x) < 0; });
				if (unseen.length) { warn.appendChild(box('warn', 'Not seen' + (kindSel ? ' as a ' + (kindSel.value === 'js' ? 'script' : 'stylesheet') : '') + ' on the pages checked: ' + unseen.join(', ') + '. Check a page that loads it, so the test can show the difference.')); }
				if (!t.length) { ok = false; }
			}
			if (need === 'image') { ok = !!(picked().length || (path && path.value.trim())); }
			if (need === 'fonts' && t.length > 2) { warn.appendChild(box('warn', 'More than two fonts often delays the first paint instead of speeding it up. Pick the ones used at the top of the page.')); }
			if (picked().some(function (k) { var p = pool().filter(function (x) { return key(x) === k; })[0]; return p && p.caution; })) { warn.appendChild(box('warn', 'You picked something marked with a caution. The test still runs, but compare both versions carefully before turning it on.')); }
			if (need === 'cdn') { ok = /^https?:\/\/[a-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._-]+)*\/?$/i.test(cdnUrl.value.trim()) && Object.keys(cdnTypes).some(function (k) { return cdnTypes[k]; }); }
			if (need === 'selector') { ok = selector.value.trim() !== '' && !/[{};<@\\]/.test(selector.value); if (!ok && selector.value.trim()) { warn.appendChild(box('bad', 'A selector can\'t contain { } ; < @ or \\.')); } }
			run.disabled = !ok || ui.speedTry.isRunning() || trial;
		}
		read = function () {
			var t = targets();
			switch (need) {
				case 'fonts': return { type: 'preload_font', label: 'Preload fonts: ' + t.map(function (f) { return f.split('/').pop(); }).join(', '), files: t };
				case 'image': var file = picked()[0] || path.value.trim(); return { type: 'preload_image', label: 'Preload main image: ' + file.split('/').pop(), file: file };
				case 'styles': return { type: 'defer_style', label: 'Defer ' + t.join(', '), handles: t };
				case 'scripts': return { type: 'delay_script', label: 'Delay ' + t.join(', '), handles: t };
				case 'scripts_defer': return { type: 'defer_script', label: 'Defer scripts: ' + t.join(', '), handles: t };
				case 'unload':
					var where = lines(pages.value);
					var rule = { type: 'unload_asset', kind: kindSel.value, label: 'Don\'t load ' + t.join(', ') + (where.length ? ' on ' + where.join(', ') : ''), handles: t };
					if (where.length) { rule.where = { types: [], include: where, exclude: [], device: 'all', visitor: 'all' }; }
					return rule;
				case 'trackers': return { type: 'delay_tracking', label: 'Delay ' + trackerNames(t).join(', '), trackers: t };
				case 'origins': return { type: 'preconnect', label: 'Connect early to ' + t.map(function (o) { return o.replace(/^https?:\/\//, '').replace(/\/$/, ''); }).join(', '), origins: t.map(function (o) { return o.replace(/\/$/, ''); }) };
				case 'cdn': return { type: 'cdn', label: 'Serve files from ' + cdnUrl.value.trim().replace(/^https?:\/\//, '').replace(/\/$/, ''), url: cdnUrl.value.trim(), types: Object.keys(cdnTypes).filter(function (k) { return cdnTypes[k]; }) };
				case 'selector': return { type: 'lazy_render', label: 'Lazy-render ' + selector.value.trim(), selector: selector.value.trim(), height: +height.value || 800 };
				default: return { type: 'speculation', label: 'Load the next page early (' + (eager === 'conservative' ? 'on press' : 'on hover') + (mode === 'prerender' ? ', prepared' : '') + ')', mode: mode, eagerness: eager };
			}
		};
		function start() {
			out.textContent = '';
			tryCustom(read(), out);
		}
		refresh();
		return el('div', {}, parts.concat([warn, out, el('div', { class: 'toolbar' }, [run, el('span', { class: 'muted' }, 'Saved switched off, then tested on real pages. You decide after seeing both versions.')])]));
	}

	/* A blank start: every rule that takes your own choices, to set up from scratch. */
	function createView() {
		var custom = lib.items.filter(function (it) { return it.needs; });
		return el('div', { class: 'ssc-detail' }, [
			el('div', { class: 'ssc-crumb' }, 'Library / Your own rule'),
			el('div', { class: 'ssc-title-row' }, el('h2', {}, 'Create your own rule')),
			el('p', {}, 'Choose what the rule should do. You then pick files from your page checks or type them in, and the rule is tested on real pages before anyone sees it.'),
			box('info', 'Rules are made from these building blocks, never from code you paste in. That keeps every rule checkable, testable and easy to undo.'),
			el('div', { class: 'ssc-make' }, custom.map(function (it) {
				return el('button', { type: 'button', class: 'ssc-make-card', on: { click: function () { libFilter = 'all'; libSelect(it.key, 'setup'); } } }, [
					icon(LIB_ICONS[it.group] || 'gauge'),
					el('span', {}, [el('b', {}, it.name), el('span', { class: 'muted' }, it.what)])
				]);
			}))
		]);
	}

	function notOffered(n, shown, i) {
		return el('div', { class: 'ssc-detail' }, [
			el('div', { class: 'ssc-crumb' }, 'Library / Not offered'),
			el('div', { class: 'ssc-title-row' }, el('h2', {}, n.name)),
			box('', [el('b', {}, 'Not offered, on purpose. '), 'Many speed plugins have this switch. Here is why this one doesn\'t.']),
			el('p', {}, n.why)
		]);
	}

	function libDetail(it, shown, i) {
		var busy = ui.speedTry.isRunning() || trial;
		var canSet = !!it.needs && it.status !== 'unavailable';
		var panesList = [['learn', 'Learn'], ['compare', 'Without / With']].concat(canSet ? [['setup', 'Set up']] : []);
		if (!libPane || !panesList.some(function (p) { return p[0] === libPane; })) { libPane = it.status === 'manual' ? 'setup' : 'learn'; }
		// The card's own description goes along, so the comparison says what this rule does.
		var sample = Object.assign({ what: it.what }, (it.fix && it.fix.rule) || it.template || { type: it.key.indexOf('recipe:') === 0 ? 'recipe' : it.key, recipe: it.key.split(':')[1] });
		var body = libPane === 'setup' ? setup(it) : libPane === 'compare' ? compare(sample, it.status === 'suggested' ? 'As suggested for this site' : 'What visitors would get') : learn(it);
		var actions = [];
		if (it.status === 'suggested') {
			actions.push(el('button', { type: 'button', class: 'button button-primary', disabled: busy, on: { click: function () { tryFix(it.fix); } } }, it.risk === 'low' ? 'Test and turn on' : 'Test and compare'));
		}
		if (it.status === 'on' || it.status === 'off') {
			actions.push(el('button', { type: 'button', class: 'button button-primary', on: { click: function () { selected = it.rules[0].id; filter = 'all'; query = ''; pane = 'overview'; go('rules'); } } }, 'Open in Rules'));
		}
		if (it.template && it.status === 'optional') {
			actions.push(el('button', { type: 'button', class: 'button button-primary', disabled: busy, on: { click: function () {
				ui.speedTry.tryRules([it.template], { label: it.name, auto: false, pages: ui.speedCheck.pages() }).catch(fail);
			} } }, 'Test and compare'));
		}
		if (!it.template && it.needs && it.status === 'optional' && libPane !== 'setup') {
			actions.push(el('button', { type: 'button', class: 'button button-primary', on: { click: function () { libPane = 'setup'; paint(); } } }, 'Set it up'));
		}
		if (it.template && (it.status === 'not_needed' || it.status === 'unchecked' || it.status === 'optional')) {
			actions.push(el('button', { type: 'button', class: 'button', disabled: busy, on: { click: function () {
				api('speed/import', 'POST', { rules: [it.template], from: 'library' }).then(function (d) {
					setRules(d.rules);
					selected = d.ids[0];
					filter = 'all';
					setView('rules');
					render(box('good', 'Added, switched off: ' + it.name + '. Use "Test first" to try it on real pages.'));
				}).catch(fail);
			} } }, 'Add it switched off'));
		}
		if (it.status === 'unchecked') {
			actions.push(el('button', { type: 'button', class: 'button', on: { click: function () { go('check'); } } }, 'Check a page'));
		}
		return el('div', { class: 'ssc-detail' }, [
			el('div', { class: 'ssc-crumb' }, 'Library / ' + it.group),
			el('div', { class: 'ssc-title-row' }, [el('h2', {}, it.name), pager(shown, i, libSelect)]),
			libBanner(it),
			failedBox((it.fix && it.fix.failed) || (it.rules.filter(function (r) { return r.failed; })[0] || {}).failed, it.fix ? it.fix.rule : null),
			el('p', {}, [it.why, ' ', el('span', { class: 'ssc-tag ' + (it.risk === 'low' ? 'on' : 'testing') }, it.risk === 'low' ? 'low risk' : 'compare first')]),
			el('div', { class: 'ssc-seg is-small', role: 'tablist' }, panesList.map(function (p) {
				return el('button', { type: 'button', role: 'tab', 'aria-selected': String(libPane === p[0]), class: libPane === p[0] ? 'is-active' : '', on: { click: function () { libPane = p[0]; paint(); } } }, p[1]);
			})),
			body,
			actions.length && libPane !== 'setup' ? el('div', { class: 'ssc-detail-actions' }, actions) : null
		]);
	}

	function libraryView() {
		if (!lib) {
			loadLibrary();
			return libError ? box('bad', [libError + ' ', el('button', { type: 'button', class: 'button', on: { click: function () { libError = ''; loadLibrary(); } } }, 'Try again')]) : el('p', { class: 'ssc-loading' }, 'Loading the library…');
		}
		var shown = libShown(), keys = shown.map(function (it) { return it.key; });
		var right;
		if (libSelected === '__create') {
			right = createView();
		} else if (/^no:\d+$/.test(libSelected || '') && libFilter === 'all') {
			right = notOffered(lib.not_offered[+libSelected.slice(3)]);
		} else {
			if (keys.indexOf(libSelected) < 0) { libSelected = keys[0] || null; libPane = null; }
			var i = keys.indexOf(libSelected);
			right = i < 0 ? el('div', { class: 'ssc-detail' }, el('p', { class: 'muted' }, 'Nothing to show for this filter.')) : libDetail(shown[i], shown, i);
		}
		return el('div', {}, [
			el('p', { class: 'muted', style: 'margin:0 0 12px' }, 'Every speed rule this plugin knows, what it does, and whether your site needs it. A rule that fits is suggested and tested before it goes live. Nothing here turns on by itself.'),
			el('div', { class: 'ssc-work' }, [libRail(shown), right])
		]);
	}

	/* ---------- Test reports: what went wrong when a rule was tested ---------- */

	var OUTCOME_TAGS = { problems_found: 'testing', left_off: 'testing', turned_on_anyway: 'testing', undone_automatically: 'problem', stopped: 'off' };

	ui.onReport = function (count) { reportCount = count; paintViews(); };

	function sharePane(r) {
		var withSite = el('input', { type: 'checkbox' });
		var pre = el('pre', { class: 'ssc-json', tabindex: '0' }, 'Loading…');
		var msg = el('span', { class: 'muted', role: 'status' }), text = '';
		function load() {
			api('speed/report-share?id=' + encodeURIComponent(r.id) + '&site=' + (withSite.checked ? 1 : 0)).then(function (d) {
				text = JSON.stringify(d, null, 2);
				pre.textContent = text;
			}).catch(function (e) { pre.textContent = e.message; });
		}
		withSite.addEventListener('change', load);
		load();
		return el('div', { class: 'section ssc-share' }, [
			el('h3', {}, 'Share this report'),
			el('p', { class: 'muted' }, 'This is exactly what you copy or download; nothing is sent anywhere. This site\'s address, page addresses and your name are left out unless you include the address. Send it to the plugin\'s author by email, or attach it to a support request.'),
			el('label', {}, [withSite, ' Include this site\'s address and page addresses']),
			pre,
			el('div', { class: 'toolbar' }, [
				el('button', { type: 'button', class: 'button button-primary', on: { click: function () {
					(navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { msg.textContent = 'Copied.'; }, function () {
						var range = document.createRange();
						range.selectNodeContents(pre);
						getSelection().removeAllRanges();
						getSelection().addRange(range);
						msg.textContent = 'Selected. Press Ctrl+C or Cmd+C to copy.';
					});
				} } }, 'Copy'),
				el('button', { type: 'button', class: 'button', on: { click: function () {
					var link = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: 'ssc-test-report-' + r.id + '.json' });
					document.body.appendChild(link);
					link.click();
					link.remove();
					setTimeout(function () { URL.revokeObjectURL(link.href); }, 2000);
					msg.textContent = 'Downloaded.';
				} } }, 'Download'),
				msg
			])
		]);
	}

	function reportCard(r) {
		var rule = r.rules[0], shareHost = el('div', {}), parts = rule && ui.speedTry.splittable(rule);
		var site = r.site || {};
		var cell = function (m, k) { return m && m[k] !== undefined && m[k] !== null ? String(m[k]) : '—'; };
		return el('div', { class: 'card ssc-report', 'data-report': r.id }, [
			el('div', { class: 'ssc-report-head' }, [
				el('span', { class: 'ssc-tag ' + (OUTCOME_TAGS[r.outcome] || 'off') }, r.outcome_text),
				el('b', {}, r.label),
				el('span', { class: 'muted' }, when(r.at) + (r.by ? ' · ' + r.by : '') + (r.device ? ' · as a ' + r.device : ''))
			]),
			r.problems.length ? el('ul', { class: 'list' }, r.problems.slice(0, 8).map(function (p) { return el('li', {}, p); })) : null,
			r.notes.length ? el('ul', { class: 'list muted' }, r.notes.slice(0, 4).map(function (n) { return el('li', {}, n); })) : null,
			r.culprits.length ? el('div', { class: 'section' }, [el('h3', {}, 'Each part on its own'), el('ul', { class: 'list' }, r.culprits.map(function (c) {
				return el('li', {}, [el('b', {}, c.target + ': '), c.problems.length ? c.problems.join(' ') : c.unmeasured ? 'not measured.' : 'no problems.']);
			}))]) : null,
			r.pages.length ? el('details', { class: 'ssc-version-rules' }, [el('summary', {}, 'Numbers for ' + r.pages.length + ' page' + (r.pages.length === 1 ? '' : 's')), el('div', { class: 'scroll' }, el('table', { class: 'widefat striped data' }, [
				el('thead', {}, el('tr', {}, [el('th', {}, 'Page'), el('th', { class: 'num' }, 'Main content (ms)'), el('th', { class: 'num' }, 'Blocking files'), el('th', { class: 'num' }, 'Requests'), el('th', { class: 'num' }, 'Script errors')])),
				el('tbody', {}, r.pages.map(function (p) {
					return el('tr', {}, [el('td', {}, p.path), el('td', { class: 'num' }, cell(p.before, 'lcp') + ' → ' + cell(p.after, 'lcp')), el('td', { class: 'num' }, cell(p.before, 'blocking') + ' → ' + cell(p.after, 'blocking')), el('td', { class: 'num' }, cell(p.before, 'requests') + ' → ' + cell(p.after, 'requests')), el('td', { class: 'num' }, cell(p.before, 'errors') + ' → ' + cell(p.after, 'errors'))]);
				}))
			]))]) : null,
			el('details', { class: 'ssc-version-rules' }, [el('summary', {}, 'Site setup'), el('div', { class: 'ssc-facts', style: 'margin-top:8px' }, [].concat.apply([], [
				['Plugin version', site.plugin], ['WordPress', site.wordpress], ['PHP', site.php], ['Server', site.server || '—'], ['Theme', site.theme],
				['Speed plugins', (site.speed_plugins || []).join(', ') || 'None'], ['Page cache', site.page_cache || 'None found'],
				['Active plugins', el('code', {}, (site.plugins || []).join(', '))]
			].map(function (f) { return [el('div', {}, f[0]), el('div', {}, f[1])]; })))]),
			shareHost,
			el('div', { class: 'toolbar' }, [
				parts && !r.culprits.length && !ui.speedTry.isRunning() ? el('button', { type: 'button', class: 'button', on: { click: function () {
					ui.speedTry.findCulprit(rule, { pages: ui.speedCheck.pages(), device: r.device || null, reportId: r.id });
				} } }, 'Find which part causes it') : null,
				el('button', { type: 'button', class: 'button', on: { click: function (ev) {
					if (shareHost.firstChild) { shareHost.textContent = ''; ev.target.textContent = 'Share…'; return; }
					shareHost.appendChild(sharePane(r));
					ev.target.textContent = 'Hide sharing';
				} } }, 'Share…'),
				el('span', { class: 'spacer', style: 'flex:1' }),
				el('button', { type: 'button', class: 'button-link button-link-delete', on: { click: function () {
					if (window.confirm('Delete this report?')) { api('speed/report-delete', 'POST', { id: r.id }).then(function (d) { reportCount = d.reports.length; paintViews(); paint(); }).catch(fail); }
				} } }, 'Delete')
			])
		]);
	}

	function reportsView() {
		var host = el('div', {}, el('p', { class: 'ssc-loading' }, 'Loading reports…'));
		api('speed/reports').then(function (d) {
			reportCount = d.reports.length;
			paintViews();
			host.textContent = '';
			host.appendChild(el('div', { class: 'card' }, [
				el('h2', {}, 'Test reports'),
				el('p', { class: 'muted' }, 'When a test finds a problem, what went wrong is kept here: the rule, the pages, the numbers and this site\'s setup. The plugin uses it to warn that a rule failed here before. To help improve the plugin, share a report with its author: copy or download it and send it yourself. Nothing is sent anywhere by itself. The last ' + d.keep + ' are kept.'),
				d.reports.length ? el('div', { class: 'toolbar' }, el('button', { type: 'button', class: 'button-link button-link-delete', on: { click: function () {
					if (window.confirm('Delete all ' + d.reports.length + ' reports? The plugin then also forgets which rules failed here.')) { api('speed/report-delete', 'POST', { id: 'all' }).then(function () { reportCount = 0; paintViews(); paint(); }).catch(fail); }
				} } }, 'Delete all reports')) : box('info', 'No problems recorded yet. When a test finds one, its details are kept here.')
			]));
			d.reports.forEach(function (r) { host.appendChild(reportCard(r)); });
			if (reportFocus) {
				var target = host.querySelector('[data-report="' + reportFocus + '"]');
				if (target) { target.classList.add('is-focus'); target.scrollIntoView({ block: 'start' }); }
				reportFocus = null;
			}
		}).catch(function (e) { host.textContent = ''; host.appendChild(box('bad', e.message)); });
		return host;
	}

	/* ---------- Drawing ---------- */

	function setView(v) {
		view = v;
		if (history.replaceState) { history.replaceState(null, '', v === 'rules' ? location.pathname + location.search : '#' + v); }
	}

	function go(v) {
		setView(v);
		paintViews();
		paint();
	}

	function paintViews() {
		var n = rules ? rules.length : 0, s = ui.speedCheck.fixes().length;
		var list = [
			['rules', 'list', 'Rules', n || s ? el('span', { class: 'n' }, n && s ? n + ' · ' + s + ' suggested' : s ? s + ' suggested' : n) : null],
			['library', 'book', 'Library', lib ? el('span', { class: 'n' }, lib.items.filter(fits).length + ' fit') : null],
			['check', 'gauge', 'Check a page', null],
			['share', 'share', 'Import or share', null],
			['history', 'clock', 'History', null],
			['reports', 'alert', 'Test reports', reportCount ? el('span', { class: 'n' }, reportCount) : null]
		];
		viewsHost.textContent = '';
		viewsHost.appendChild(el('div', { class: 'ssc-views' }, el('div', { class: 'ssc-seg', role: 'tablist' }, list.map(function (v) {
			return el('button', { type: 'button', role: 'tab', 'aria-selected': String(view === v[0]), class: view === v[0] ? 'is-active' : '', on: { click: function () { go(v[0]); } } }, [icon(v[1], 16), v[2], v[3]]);
		}))));
	}

	/* Only the part below the view switch. The test frames above it must never move, or they reload. */
	function paint() {
		work.textContent = '';
		if (view === 'check') { work.appendChild(ui.speedCheck.host); return; }
		if (view === 'share') { work.appendChild(profileCard()); return; }
		if (view === 'history') { work.appendChild(historyView()); return; }
		if (view === 'library') { work.appendChild(libraryView()); return; }
		if (view === 'reports') { work.appendChild(reportsView()); return; }
		work.appendChild(workbench());
		var o = othersBox();
		if (o) { work.appendChild(o); }
	}

	function render(note) {
		// Redrawing would move the test's frames, and a moved frame reloads and ruins the measurement.
		if (ui.speedTry.isRunning()) { return; }
		paintViews();
		show(note || null, trialBox(), ui.speedTry.host, viewsHost, work);
		paint();
	}

	function load(note) {
		return api('speed').then(function (d) { keep(d); render(note); loadLibrary(); }).catch(function (e) {
			if (rules === null) { loadError = e.message; }
			fail(e);
		});
	}
	ui.speedReload = function () { return load(); };

	/* The page check found new fixes, or lost some. Redraw the list only when that changes what it shows. */
	ui.onFixes = function () {
		var sig = JSON.stringify(ui.speedCheck.fixes().map(function (f) { return f.title; })) + ui.speedCheck.page().url;
		if (sig === fixSig) { return; }
		fixSig = sig;
		lib = null;
		loadLibrary();
		paintViews();
		if (view === 'rules' && !ui.speedTry.isRunning()) { paint(); }
	};

	ui.speedCheck.start();
	render();
	load();
}());
