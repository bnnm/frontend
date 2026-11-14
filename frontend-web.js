/* main web control and glue */

"use strict";
var ns_wb = new function() {

// helpers
const $_id = (id) => document.getElementById(id);

function Web(cfg, db, pt) {
    /* global elems; note that subpages generate elems */
    let $stylebtn = $_id('banana-style');
    let $themebtn = $_id('banana-theme');
    let $ostheme = window.matchMedia('(prefers-color-scheme: dark)');
    let $main = $_id('main');
    let $paths = $_id('paths');

    let $form = $_id('searchform');
    let $fpath = $form['path'];
    let $ftext = $form['text'];
    let $fsite = $form['site'];
    let $fpage = $form['page'];
    let $fset  = $form['set'];
    let $fexts = $form['exts'];
    let $fnoexts = $form['noexts'];
    let $fsort = $form['sort'];

    let last_target = null;
    let user_theme = 'system';
    let theme_order = ['system', 'light', 'dark'];

    // style switch
    $stylebtn.addEventListener('click', (event) => {
        toggle_style();
    });

    // theme switch
    $themebtn.addEventListener('click', (event) => {
        toggle_theme();
    });

    // system theme listener
    $ostheme.addEventListener('change', (event) => {
        if (user_theme === 'system')
            document.body.classList.toggle('theme-dark', event.matches);
    });

    // navigation
    $paths.addEventListener('click', (event) => {
        // use current url and cancel to avoid refreshing the whole app
        update_browser_url(event.target.href);
        load_path();
        event.preventDefault();
    });

    // tag, pagination
    $main.addEventListener('click', (event) => {
        if (!event.target.matches('[data-site], [data-page], [data-set], [data-ext], [data-sort]'))
            return;

        enable_effects(event.target);

        let $exts_exclude = $_id('exts-matching-exclude');
        console.log($exts_exclude);
        if ($exts_exclude) {
            toggle_tag_filter(event.target, $exts_exclude.checked)
        }

        load_filters(event.target);

        update_browser_url();

        // prevent submit when multiexts is checked (uses button)
        let $exts_multi = $_id('exts-selection-multiple');
        if ($exts_multi && $exts_multi.checked) {
            return;
        }

        submit();

        //TODO: dispatchEvent (no validation), onclick, requestSubmit (no safari)
        //$form.submit();
    });

    $main.addEventListener('click', (event) => {
        if (!event.target.matches('[data-tags-filter]'))
            return;
        submit();
    });

    // middle click
    $main.addEventListener('mousedown', (event) => {
        if (!event.target.matches('[data-site], [data-page], [data-set], [data-ext], [data-sort]'))
            return;
        if (event.button !== 1)
            return;

        //TODO: improve
        let filters = save_filters();

        load_filters(event.target);

        let url = get_form_url();
        window.open(url, "_blank");
        event.preventDefault();

        restore_filters(filters);
    });

    // search form
    $form.addEventListener('submit', (event) => {
        //always reset some values when searching via form submit
        $fpath.value = '';
        $fpage.value = '';
        $fset.value = '';

        update_browser_url();
        submit(true);
        event.preventDefault();
    });

    // history
    window.addEventListener('popstate', (event) => {
        //close_overlay(); //TODO: improve
        document.body.classList.remove('overlayed');

        load_path();
        //load_params();
        //submit();

        //TODO: not current
        //console.log("pop", event.state, event.state.curr_x, event.state.curr_y);
        //if (event.state)
        //   window.scroll(event.state.curr_x, event.state.curr_y);
    });


    // load theme
    load_theme()

    // initial action is to display results
    load_path();

    // based on browser url
    async function submit(direct_submit) {
        if ($fexts.value || $fnoexts.value) {
            await load_main_exts();
        }

        // clicking on set icon = only show set, reading from URL = show both
        let set = $fset.value;
        if (!set || direct_submit)
            show_results();

        if (set)
            submit_current_set();
    }

    function save_filters() {
        let filters = {
            fpath: $fpath.value,
            fset: $fset.value,
            fpage: $fpage.value,
            fsite: $fsite.value,
            fexts: $fexts.value,
            fnoexts: $fnoexts.value,
            fsort: $fsort.value,
        }
        return filters;
    }

    function restore_filters(filters) {
        $fpath.value = filters.fpath;
        $fset.value = filters.fset;
        $fpage.value = filters.fpage;
        $fsite.value = filters.fsite;
        $fexts.value = filters.fexts;
        $fnoexts.value = filters.fnoexts;
        $fsort.value = filters.fsort;
    }

    function _toggle_exts(exts, ext) {
        exts = exts ? exts.split(',') : [];
        let i = exts.indexOf(ext);
        if (i >= 0)
            exts.splice(i, 1);
        else
            exts.push(ext);

        return exts.join(',');
    }

    function _remove_exts(exts, ext) {
        exts = exts ? exts.split(',') : [];
        let i = exts.indexOf(ext);
        if (i >= 0) {
            exts.splice(i, 1);
        }

        return exts.join(',');
    }

    function load_filters(target) {
        let ds = target.dataset;

        //TODO: call reset function?
        $fpath.value = '';
        $fset.value = '';
        //$fexts.value = '';
        //$fnoexts.value = '';
        //$fsort.value = '';

        let site = ds.site;
        if (site !== undefined) {
            if (site === $fsite.value)
                site = '';
            $fpage.value = '';
            $fsite.value = site;
        }

        let page = ds.page;
        if (page !== undefined) {
            $fpage.value = page;
            window.scroll(0,0);
        }

        let set = ds.set;
        if (set !== undefined) {
            $fset.value = set;
        }

        let ext = ds.ext;
        if (ext !== undefined) {
            if (ds.tagExcluded !== undefined) {
                $fnoexts.value = _toggle_exts($fnoexts.value, ext);
                $fexts.value = _remove_exts($fexts.value, ext);
            }
            else {
                $fexts.value = _toggle_exts($fexts.value, ext)
                $fnoexts.value = _remove_exts($fnoexts.value, ext);
            }
        }

        let sort = ds.sort;
        if (sort !== undefined) {
            if (sort === $fsort.value)
                sort = '';
            $fsort.value = sort;
        }
    }

    function submit_current_set() {
        let setId = $fset.value;

        db.query_set_by_id(setId)
        let set = db.set;
        //if (!set) ???

        db.query_filelist(set.inode)
        if (db.filelist) {
            show_filelist();
        }
        else {
            let url = '';

            if (cfg.WB_USE_EXTERNAL_FILELISTS_SAMEFOLDER)
                url = `${set.url}.json`;
            else if (cfg.WB_USE_EXTERNAL_FILELISTS_SUBFOLDER)
                url = `https://${set.subdomain}.joshw.info/.filelists/${set.name}.json`;
            else // internal
                url = `./filelists/${set.subdomain}/${set.name}.json`;

            // TODO fix_url helper
            if (url.indexOf('%'))
                url = url.replace(/%/g, '%25')
            if (set.url.indexOf('#'))
                url = url.replace(/#/g, '%23')

            if (cfg.WB_FORCE_SET_RELOAD)
                url += '?' + Math.random();
            load_filelist(set, url);
        }
    }

    function enable_effects(target) {
        last_target = null;
        if (!target.matches('[data-set]'))
            return;
        // loading filelist gets an external file and may take a moment, show an spinner

        target.classList.add('spinner');
        last_target = target;
    }

    function disable_effects(target) {
        if (last_target)
            last_target.classList.remove('spinner');
        last_target = null;
    }

    function get_form_url(current) {
        if (current)
            return current;
        
        let data = new FormData($form)
        let params = new URLSearchParams(data);

        // clean empty params (with a copy)
        [...params.entries()].forEach(([key, value]) => {
            if (!value) //0 or ''
                params.delete(key);
        });

        let url = params.toString();
        url = `?${url}`; //force '?' (update)

        return url;
    }

    function update_browser_url(current) {
        let state = {
            //curr_x: 0, //window.pageXOffset,
            //curr_y: document.body.offsetTop //window.pageYOffset,
        }

        let url = get_form_url(current);
        history.pushState(state, null, url);
    }

    function load_params() {
        //$form.reset(); //no good in hidden fields
        $fpath.value = '';
        $ftext.value = '';
        $fsite.value = '';
        $fpage.value = '';
        $fset.value = '';
        $fexts.value = '';
        $fnoexts.value = '';
        $fsort.value = '';

        if (location.search) {
            let params = new URLSearchParams(location.search);
            for (let p of params.keys()) {
                if ($form[p])
                    $form[p].value = params.get(p);
            }
        }
    }

    function handle_errors(error) {
        pt.print_error("Couldn't load data :(");
        console.error('handle_errors:', error);
    }

    async function load_path() {
        load_params();

        await load_sets(); //always preload index
        if ($fpath.value == 'exts') {
            await load_main_exts();
            show_main_exts();
        } else {
            //await load_sets();
            //show_results();
            submit(true);
        }
    }

    async function load_sets() {
        if (db.has_sets())
            return;
        try {
            const response = await fetch(cfg.WB_SETS_URL);
            const json = await response.json()
            db.init_index(json);
        } catch(e) {
            handle_errors(e);
        }
    }

    async function load_main_exts() {
        if (db.has_exts())
            return;
        try {
            const response = await fetch(cfg.WB_EXTS_URL);
            const json = await response.json()
            db.init_exts(json);
        } catch(e) {
            handle_errors(e);
        }
    }

    function load_filelist(set, url) {
        // get json with single set info
        fetch(url)
            .then((res) => res.json())
            .then((response) => {
                db.init_filelist(set, response);
                show_filelist();
            })
            .catch((error) => {
                // bad response/no file
                //console.error('Error:', error);
                show_filelist();
            });
    }

    function get_query() {

        let q = {
            text: $ftext.value,
            site: $fsite.value,
            exts: $fexts.value,
            noexts: $fnoexts.value,
            sort: $fsort.value,
            showRecent: false,
        }

        if (q.sort == cfg.DB_SORT_RECENT) {
            q.showRecent = true;
        }

        if (!q.text && !q.exts && !q.noexts) {
            q.showRecent = true;
            q.sort = cfg.DB_SORT_RECENT;
        }
        return q;
    }

    function show_results() {
        let q = get_query();
        db.query_search(q);

        if (q.showRecent)
            pt.print_recent();
        else
            pt.print_search();
    }

    function show_main_exts() {
        pt.print_loader();

        //let q = get_query();
        db.query_exts();

        pt.print_path_exts();
    }

    function show_filelist() {
        let q = $fset.value;
        db.query_filelist(q);

        pt.print_filelist();

        open_overlay();

        disable_effects();
    }

    function open_overlay() {
        let $overlay = $_id('overlay');

        document.body.classList.add('overlayed');
        $overlay.addEventListener('click', (event) => {
            let $target = event.target;

            if ($target.matches('.filelist-back')) {
                close_overlay();
            }

            if ($target.matches('.toggle-size')) {
                $overlay.classList.toggle('hide-size');
                $target.classList.toggle('selected');
            }

            if ($target.matches('.toggle-date')) {
                $overlay.classList.toggle('hide-date');
                $target.classList.toggle('selected');
            }

            if ($target.matches('.toggle-crc')) {
                $overlay.classList.toggle('hide-crc');
                $target.classList.toggle('selected');
            }

            if ($target.matches('.toggle-ext')) {
                let ext = $target.dataset.fileext;
                let $files = $overlay.getElementsByClassName(`hide-ext-${ext}`);
                for (let $file of $files) {
                    let $item = $file.closest('.filelist-item')
                    $item.classList.toggle('hidden');
                }

                $target.classList.toggle('selected');
            }
        });

        document.addEventListener('keydown', handle_escape);
        $overlay.addEventListener('click', (event) => {
            if (!event.target.matches('.filelist'))
                return;
            close_overlay();
        });
    }

    function handle_escape(event) {
        if (event.key === "Escape" || event.key === "Esc") {
            close_overlay();
        }
    }

    function close_overlay() {
        let $overlay = $_id('overlay');
        if (!$overlay)
            return;

        document.body.classList.remove('overlayed');
        $overlay.remove();
        $fset.value = '';
        update_browser_url();

        document.removeEventListener('keydown', handle_escape);
    }


    function toggle_theme() {
        // reevaluate theme order whenever transitioning out of system theme
        if (user_theme === 'system') {
            theme_order = $ostheme.matches ? ['system', 'light', 'dark'] : ['system', 'dark', 'light'];
        }

        const next_index = (theme_order.indexOf(user_theme) + 1) % 3;
        set_theme(theme_order[next_index]);
    }

    function toggle_style() {
        const is_classic = document.body.classList.contains('style-classic');
        document.body.classList.toggle('style-classic', !is_classic);
        localStorage.setItem('style', !is_classic ? 'classic' : 'default');
    }

    function load_theme() {
        let saved_theme = localStorage.getItem('theme');

        if (localStorage.getItem('style') === 'classic')
            document.body.classList.add('style-classic');
        else
            document.body.classList.remove('style-classic');

        // override initial theme order based on saved theme
        if (saved_theme === 'light')
            theme_order = ['light', 'dark', 'system'];
        else if (saved_theme === 'dark')
            theme_order = ['dark', 'light', 'system'];
        else
            saved_theme = 'system';

        set_theme(saved_theme);
    }

    function set_theme(mode) {
        user_theme = mode;
        localStorage.setItem('theme', mode);
        $themebtn.title = `Theme: ${mode}`;

        // apply theme and update button style
        if (mode === 'dark') {
            document.body.classList.toggle('theme-dark', true);
            $themebtn.classList.add('icon-fullbw');
            $themebtn.classList.remove('icon-halfbw');
        } else if (mode === 'light') {
            document.body.classList.toggle('theme-dark', false);
            $themebtn.classList.remove('icon-fullbw');
            $themebtn.classList.remove('icon-halfbw');
        } else {
            document.body.classList.toggle('theme-dark', $ostheme.matches);
            $themebtn.classList.remove('icon-fullbw');
            $themebtn.classList.add('icon-halfbw');
        }
    }

    function toggle_tag_filter(target, exclude) {
        let ds = target.dataset;

        if (exclude) {
            delete ds.tagIncluded;

            if (ds.tagExcluded === 'true') {
                ds.tagExcluded = 'false';
            } else {
                ds.tagExcluded = 'true';
            }
        } else {
            delete ds.tagExcluded;

            if (ds.tagIncluded === 'true') {
                ds.tagIncluded = 'false';
            } else {
                ds.tagIncluded = 'true';
            }
        }
    }
}


//export
this.Web = Web;
}
