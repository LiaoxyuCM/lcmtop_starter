import './style.scss';
import $ from "jquery";

//////////////////////////
// Focus input bar
const $text = $(".eng-c");
// Init
let commandMode: boolean = true;
let historyEnabled: boolean = Boolean(localStorage.getItem("history") ?? true);
let historyContent: string[] = [];
let historyIdx: number = -1;
let searchEngine: string = localStorage.getItem("engine") ?? "bing";
const special: {"/theme": Record<string, string[]>, "/history": Record<string, () => void>} = {
  "/theme": {
    light: ["000", "111", "666", "ededed"],
    dark:  ["fff", "eee", "999", "121212"]
  },
  "/history": {
    enable: () => {historyEnabled = true; localStorage.setItem("history", ".")},
    disable: () => {historyEnabled = false; localStorage.setItem("history", "")},
    clear: () => {historyContent = []; historyIdx = -1;}
  }
}
let customTheme: string[] = (
  localStorage.getItem("custom-theme") ?? "fff eee 999 121212"
).split(" ");
const parts: string[] = ["theme", "history", "engine-commands", "engine", "hitokoto", "data", ""];
let activePart: string = "";
let commandHelps: Record<string, JQuery<HTMLElement>> = {};
let rawQuery: string = "";
let hitokotoAvailable: boolean = Boolean(localStorage.getItem("hitokoto-available") ?? true);
let docActive: boolean = false;
let helpDocs: Record<string, {content: string, cmd: string}> = {
  "set-engines": {
    content: "<p><code>name</code> 要求只能有英文字母,数字,下划线或横杠;<br><code>url</code> 不需要引号包裹,也不能包含空格(使用<code>%20</code>代替)</p>",
    cmd: "/engine ~ set "
  },
  "del-engines": {
    content: "<p>只有要删除的搜索引擎不是你现在设置的搜索引擎, 才会执行删除</p>",
    cmd: "/engine ~ unset "
  },
  "history": {
    content: "<p>关闭标签页后网页内保存的历史数据将会被清除<br>按下 <code class=\"key\">↑</code> 或 <code class=\"key\">↓</code> 浏览当前会话的搜索历史</p>",
    cmd: "/history "
  },
  "hitokoto": {
    content: "<p>这里的所有相关设置全部仅宽 &gt; 550px 才会生效<br>获取hitokoto失败时, 默认不显示hitokoto; 若运行了<code>/hitokoto show</code>还是不显示hitokoto, 请尝试<code>/hitokoto refresh</code><br>hitokoto的内容由v1.hitokoto.cn提供, <b>不能完全代表本站立场</b></p>",
    cmd: "/hitokoto "
  },
  "colorpattern": {
    content: "<p>参数<code>color</code>可以填 <code>rrggbb</code>型 或者 <code>rgb</code>型 (都不带<code>#</code>) 但不支持填颜色短语<br>可以填 <code>~</code> 代表当前颜色<br>exp. <code>/theme ~ ~ ~ 000</code></p>",
    cmd: "/theme "
  },
  "tricks": {
    content: `<p>
      欢迎使用lcmtop-starter, 下面是一些使用技巧
      <br>输入框默认为聚焦状态, 此时可以按 <code class=\"key\">ESC</code> 失焦
      <br>在失焦状态下, 按下 <code class="key">/</code> 聚焦输入框
      <br>聚焦状态下再次按下 <code class="key">/</code> 可以进入命令模式 (最明显的就是下面的命令提示)
      <br>可以按Tab进行命令补全
      <br>关于历史记录的操作方法已在<code>/doc history</code>中阐明
      <br>设备要求可以去<code>/doc device-req</code>查看
    </p>`,
    cmd: ""
  },
  "device-req": {
    content: "<p>虽然做了移动端适配, 但是我们仍然建议使用电脑或者有实体键盘连接的设备<br>浏览器最好不要用 IE 或者 低等级的现代浏览器内核 浏览</p>",
    cmd: ""
  }
}
function htmlEscape(raw: string): string {
  return raw.replace(/[&<>"'/]/g, (match: string) => {
    switch (match) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case "'": return '&#x27;';
      case '/': return '&#x2F;';
      default: return match;
    }
  });
}
parts.forEach((part: string) => {
  commandHelps[part] = $(`.command-help__scope--${part}`);
});
function enKVpair(data: Record<string, string>): string {
  return Object.entries(data)
    .map(([key, value]) => `${key} ${value}`)
    .join('\n');
}
function deKVpair(text: string | null): Record<string, string> | null {
  return text != null ? Object.fromEntries(
    text.split('\n').map((pair: string) => {
      const [key, ...urlParts] = pair.split(' ');
      return [key, urlParts.join(' ')];
    })
  ) : text;
}
function showError(text: string, here: boolean = true) {
  $(".doc-help__lvl--sub")
    .html(`错误：${text + (here ? "&lt;&lt;&lt;这里" : "")}`)
    .css({display: "block"});
  docActive = true;
}
const egDF: Record<string, string> = {
  "baidu": "https://baidu.com/s?wd=%s",
  "bilibili": "https://search.bilibili.com/all?keyword=%s",
  "bing": "https://bing.com/?q=%s",
  "duckduckgo": "https://duckduckgo.com/?q=%s",
  "github": "https://github.com/search?q=%s",
  "google": "https://google.com/search?q=%s",
  "sogou": "https://sogou.com/web?query=%s",
  "yandex": "https://yandex.com/search/?text=%s"
}
let engines: Record<string, string> = deKVpair(localStorage.getItem("engines")) ?? { ...egDF }
function renderEngines(){
  let engineHTML = "";
  Object.entries(engines).map(([key, _]) => {
    engineHTML += `<p class="context__type--engine context__engine--${key}">/engine ${htmlEscape(key)}</p>`
  });
  $(".command-help__scope--engine").append(engineHTML);
}
function renderBgCustomTheme(theme: string[]) {
  for (let i: number = 0; i < 4; i++) {
    document.body.style.setProperty(`--c-${i+1}`, theme[i] ? `#${theme[i]}` : "");
  }
}
renderEngines();
renderBgCustomTheme(customTheme);
// Get hitokoto
let hitokoto: string = '';
let rawHitokoto: string = '';
function refreshHitokoto() {
  $.get("https://v1.hitokoto.cn/").done((data) => {
    rawHitokoto = data.hitokoto;
    hitokoto = ' - ' + rawHitokoto;
  }).fail((_) => {});
}

refreshHitokoto();
// Setup placeholder
const month: string[] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const now: Date = new Date();
const pad: (x: number) => string = (x: number) => String(x).padStart(2,'0');
let baseText: string = '';
let subText: string = '';
function updateClock(){
  now.setTime(Date.now());
  baseText = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  subText = `, ${month[now.getMonth()]} ${pad(now.getDate())}, ${now.getFullYear()}`;
  $text.attr(
    "placeholder",
    baseText
    + (($(window).width() ?? 500) > 220 ? subText : "")
    + ((($(window).width() ?? 500) > 550) && hitokotoAvailable ? hitokoto : "")
  );
  requestAnimationFrame(updateClock);
}
updateClock();

//////////////////////////
// Command autocomplete & filtering helpers
// Structured command definitions keyed by the `part` scope they belong to.
// Each entry: [commandPrefix, description]
// The `part` key maps to .command-help__scope--<part> in the DOM.
const commandDefs: Record<string, string[]> = {
  "": [
    "/theme", "/history", "/engine", "/hitokoto", "/data", "/doc", "/disable-command", "//"
  ],
  "theme": ["light", "dark"],
  "history": ["enable", "disable", "clear"],
  "engine": [],
  "engine-commands": ["set", "unset", "reset"],
  "hitokoto": ["favorite", "show", "hide", "refresh"],
  "data": ["export clipboard", "export file", "import"]
};

// Returns the ordered list of `parts` scopes that apply to a given query prefix.
function scopesForQuery(query: string): string[] {
  const q = query.startsWith("/") ? query : "/" + query;
  const out: string[] = [""];
  // Match longest first so engine-commands beats engine
  const ordered = parts.slice().sort((a, b) => b.length - a.length);
  ordered.forEach(p => {
    if (!p) return;
    const ptc = p == "engine-commands" ? "engine ~ " : p + " ";
    if (q.startsWith(`/${ptc}`)) out.push(p);
  });
  return out;
}

// Build full suggestion strings for a given scope + its prefix.
function suggestionsForScope(scope: string): string[] {
  const defs = commandDefs[scope] ?? [];
  const prefix = scope === "" ? "/" :
    scope === "engine-commands" ? "/engine ~ " : `/${scope} `;
  return defs.map(d => prefix + d);
}

// Static suggestion list: all commands from all scopes (used for prefix/root completion).
function allSuggestions(): string[] {
  const out: string[] = [];
  Object.keys(commandDefs).forEach(scope => {
    if (scope === "") {
      // root entries are already full commands
      commandDefs[""].forEach(d => out.push(d));
    } else {
      out.push(...suggestionsForScope(scope));
    }
  });
  return [...new Set(out)];
}

// Suggestions relevant to the current query: prefer the most specific active scope.
function collectSuggestions(query: string): string[] {
  const scopes = scopesForQuery(query);
  const specific = scopes[scopes.length - 1];
  if (specific !== "") {
    return suggestionsForScope(specific);
  }
  return allSuggestions();
}

let suggestions: string[] = [];
let suggestionIdx: number = -1;

// Dim help entries that don't match the current query (uses .ign class).
// Matches against commandDefs entries inside each scope, not the DOM textContent.
function filterHelp() {
  $(".command-help__layout--sub p, .command-help__lvl--sub > p").removeClass("ign");
  const q = rawQuery.trim().toLowerCase();
  if (!q.startsWith("/")) return;

  const tokens = q.split(/\s+/);
  const lastToken = tokens[tokens.length - 1].replace(/^\//, "");

  // For every scope, compute which of its defined commands match.
  parts.forEach(part => {
    const $scope = commandHelps[part];
    if (!$scope || $scope.length === 0) return;
    const defs = commandDefs[part] ?? [];
    // Find <p> elements within this scope in order; commandDefs order == rendered order
    const $ps = $scope.find(".command-help__layout--sub p, .command-help__lvl--sub > p");
    $ps.each((i, el) => {
      const def = defs[i];
      if (def == null) {
        // Extra <p>s (e.g. custom engines) match by their own suffix
        const $el = $(el);
        const text = $el.clone().children(".description").remove().end().text().trim().toLowerCase();
        const matches =
          text.startsWith(q) ||
          (lastToken !== "" && text.includes(lastToken));
        if (!matches) $el.addClass("ign");
        return;
      }
      const cmdLower = def.toLowerCase();
      const matches =
        cmdLower.startsWith(lastToken) ||
        (lastToken !== "" && cmdLower.includes(lastToken));
      if (!matches) $(el).addClass("ign");
    });
  });
}

// Handle search
$text.on('keydown', (event: JQuery.KeyboardEventBase) => {
  // do search and commands
  if (docActive) {
    $(`.doc-help__lvl--sub`)
      .html("")
      .css({display: "none"});
    docActive = false;
  }
  if (event.key === 'Tab') {
    event.preventDefault();
    if (!commandMode) return;
    rawQuery = String($text.val() ?? "");
    if (!rawQuery.startsWith("/")) return;

    // Split preserving whitespace so earlier tokens stay intact
    const tokens: string[] = rawQuery.split(/(\s+)/);
    const lastIdx: number = tokens.length - 1;
    const lastTok: string = tokens[lastIdx];
    const lowLast: string = lastTok.toLowerCase();

    suggestions = collectSuggestions(rawQuery);

    // Strategy: find every suggestion that could yield a next word.
    // We complete exactly ONE word, so we compute the set of distinct
    // words that would be inserted and require it to be a singleton.
    const insertedWords: string[] = [];

    suggestions.forEach(s => {
      const sLow = s.toLowerCase();
      // Case A: suggestion starts with the entire current query -> next word
      if (sLow.startsWith(rawQuery.toLowerCase()) && sLow !== rawQuery.toLowerCase()) {
        const rest = s.slice(rawQuery.length);
        const w = rest.split(/\s+/)[0];
        if (w) insertedWords.push(w);
        return;
      }
      // Case B: suggestion's last word starts with the typed last token
      const words = s.split(/\s+/);
      const w = words[words.length - 1];
      if (w && w.toLowerCase().startsWith(lowLast) && w.toLowerCase() !== lowLast) {
        insertedWords.push(w);
      }
    });

    const uniqueWords = [...new Set(insertedWords)];
    // No match, or ambiguous (2+ distinct words) -> do not complete
    if (uniqueWords.length !== 1) return;

    // Append exactly one word to the last token
    tokens[lastIdx] = lastTok + uniqueWords[0];
    $text.val(tokens.join(""));
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    suggestionIdx = -1;
    $text.trigger("blur");
  } else if (event.key === 'Enter') {
    rawQuery = (String($text.val() ?? "")).trim();
    $text.val("");
    suggestionIdx = -1;
    if (historyEnabled) {
      historyIdx += 1;
      if (historyContent[historyIdx]) {
        historyContent.splice(historyIdx);
      }
    }
    const chitokoto: string = ((($(window).width() ?? 500) > 550) && hitokotoAvailable ? rawHitokoto : "");
    if (rawQuery.startsWith("/") && commandMode) {
      try {
        const kwSplits: string[] = rawQuery.split(" ");
        const rootKw: string = kwSplits[0];
        let subKw: string = "";
        const colorpattern: RegExp = /^[\da-f]{3}([\da-f]{3})?$|^\~$/i;
        if (rawQuery.startsWith("//")) {
          const query: string = encodeURIComponent(rawQuery.slice(1));
          window.open(engines[searchEngine].replace(/%s/g, query), "_blank");
        } else switch (rootKw) {
          case "/theme":
            subKw = kwSplits[1];
            if (special[rootKw][subKw]) {
              const themeTemp: string[] = [...special[rootKw][subKw]];
              renderBgCustomTheme(themeTemp);
              customTheme = [...themeTemp];
              localStorage.setItem("custom-theme", themeTemp.join(" "));
            } else if (colorpattern.test(kwSplits[1])) {
              if (
                 !colorpattern.test(kwSplits[2])
              || !colorpattern.test(kwSplits[3])
              || !colorpattern.test(kwSplits[4])
              ) {
                let nErr: number = 1;
                let nNerr: number[] = [];
                for (let i: number = 2; i < 5; i++) {
                  if (colorpattern.test(kwSplits[i])) {
                    nNerr.push(i);
                  } else {
                    nErr = i;
                    break;
                  }
                }
                showError(`颜色不合法 /theme ${htmlEscape(kwSplits[1])} ${
                  htmlEscape(nNerr.map((i: number) => kwSplits[i] + " ").join(""))
                }<b>${htmlEscape(kwSplits[nErr])}</b>`);
              } else {
                const themeLs: string[] = [...kwSplits].slice(1).map((clr: string, idx: number) => {
                  if (clr == "~") {
                    return customTheme[idx];
                  } else {
                    return clr;
                  }
                });
                renderBgCustomTheme(themeLs);
                customTheme = [...themeLs];
                localStorage.setItem("custom-theme", themeLs.join(" "));
              }
            } else {
              showError(`不知道你想设什么主题 /theme <b>${htmlEscape(subKw)}</b>`);
            }
            break;
          case "/history":
            subKw = kwSplits[1];
            if (special[rootKw][subKw]) {
              special[rootKw][subKw]();
            } else {
              showError(`不知道你要怎么操作历史记录 /history <b>${htmlEscape(subKw)}</b>`);
            }
            break;
          case "/engine":
            subKw = kwSplits[1];
            if (subKw != "~") {
              if (engines[subKw]) {
                searchEngine = subKw;
                localStorage.setItem("engine", subKw);
              } else {
                showError(`不知道你要切哪个搜索引擎 /engine <b>${htmlEscape(subKw)}</b>`);
              }
              break;
            }
            const option: string = kwSplits[2];
            const engname: string = kwSplits[3];
            if (!(/^[A-Za-z0-9\-_]+$/.test(engname))) {
              showError(`<code>name</code>只能包含字母,数字,横杠或下划线 /engine ~ ${htmlEscape(option)} <b>${htmlEscape(engname)}</b>`);
              break;
            }
            if (option == "set") {
              const url: string = kwSplits[4];
              engines[engname] = url;
              $(".command-help__scope--engine").append(`<p class="context__engine--${engname}">/engine ${engname}</p>`);
            } else if (option == "unset") {
              if (!engines[engname]) {
                showError(`找不到这个搜索引擎 /engine ~ unset <b>${engname}</b>`);
              }
              if (searchEngine != engname) {
                delete engines[engname];
                $(`.context__engine--${engname}`).remove();
              } else {
                showError(`删不掉当前正在用的搜索引擎 /engine ~ unset <b>${engname}</b>`);
              }
            } else if (option == "reset") {
              engines = { ...egDF };
              searchEngine = "bing";
              localStorage.setItem("engine", "bing");
              $(".context__type--engine").remove();
              renderEngines();
            } else {
              showError(`不知道你要对搜索引擎干什么 /engine ~ <b>${htmlEscape(option)}</b>`);
            }

            localStorage.setItem("engines", enKVpair(engines));
            break;
          case "/hitokoto":
            subKw = kwSplits[1];
            if (subKw == "favorite") {
              if (navigator.clipboard) {
                navigator.clipboard.writeText(rawHitokoto).catch(_ => {
                  showError("文本复制失败", false);
                });
              } else {
                showError("浏览器不支持navigator.clipboard, 请更换新版浏览器", false);
              }
            } else if (subKw == "show") {
              hitokotoAvailable = true;
              localStorage.setItem("hitokoto-available", ".");
            } else if (subKw == "hide") {
              hitokotoAvailable = false;
              localStorage.setItem("hitokoto-available", "");
            } else if (subKw == "refresh") {
              refreshHitokoto();
            } else {
              showError(`不知道你要怎么设置一言 /hitokoto <b>${htmlEscape(subKw)}</b>`);
            }
            break;
          case "/doc":
            subKw = kwSplits[1];
            if (helpDocs[subKw]) {
              $(`.doc-help__lvl--sub`)
                .html(helpDocs[subKw].content)
                .css({display: "block"});

              $text.val(helpDocs[subKw].cmd);
              docActive = true;
            } else {
              showError(`没有这个文档 /doc <b>${htmlEscape(subKw)}</b>`);
            }
            break;
          case "/data":
            subKw = kwSplits[1];
            if (subKw == "export") {
              const data2export: string = JSON.stringify({starter:{
                history: historyEnabled ? "." : "",
                engine: searchEngine,
                engines: enKVpair(engines),
                hitokoto: hitokotoAvailable ? "." : "",
                theme: customTheme.join(" ")
              }});
              if (kwSplits[2] == "file") {
                const blob: Blob = new Blob([data2export], {type: 'application/json'});
                const anchor: HTMLAnchorElement = document.createElement('a');
                anchor.href = URL.createObjectURL(blob);
                anchor.download = 'starterdata.json';
                anchor.click();
              } else if (kwSplits[2] == "clipboard") {
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(data2export).then(() => {
                    $(".doc-help__lvl--sub")
                      .html("已复制到剪贴板")
                      .css({display: "block"});
                    docActive = true;
                  }).catch(_ => {
                    showError("文本复制失败", false);
                  });
                } else {
                  showError("浏览器不支持navigator.clipboard, 请更换新版浏览器", false);
                }
              } else {
                showError(`你要怎么导入数据? /data export <b>${htmlEscape(kwSplits[2])}</b>`);
              }
            } else if (subKw == "import") {
              try {
                const importedData = JSON.parse(rawQuery.slice(13));
                if (!importedData.starter) {
                  showError('无效的配置文件: 缺少 starter 字段', false);
                  return;
                }
                const config = importedData.starter;

                if (config.history) localStorage.setItem("history", config.history);
                if (config.engine) localStorage.setItem("engine", config.engine);
                if (config.engines) localStorage.setItem("engines", config.engines);
                if (config.hitokoto) localStorage.setItem("hitokoto-available", config.hitokoto);
                if (config.theme) localStorage.setItem("custom-theme", config.theme);

                $(".doc-help__lvl--sub")
                  .html("配置已导入, 请刷新(Ctrl/Cmd+R)以生效")
                  .css({display: "block"});
                docActive = true;
              } catch (_) {
                showError("解析失败", false);
              }
            } else {
              showError(`不知道你要对数据干什么 /data <b>${htmlEscape(subKw)}</b>`);
            }
            break;
          case "/disable-command":
            commandMode = false;
            break;
          default:
            showError(`不知道你想使用什么命令 /<b>${htmlEscape(rootKw.slice(1))}</b>`);
            break;
        }
        commandHelps[activePart].css({"display": "none"});
      } catch (e) {
        showError(`参数没传对`, false);
      }
    } else {
      const query: string = encodeURIComponent(rawQuery || chitokoto);
      window.open(engines[searchEngine].replace(/%s/g, query), "_blank");
    }
    if (historyEnabled) {
      if ((rawQuery || chitokoto) && historyContent[historyContent.length-1] != (rawQuery || chitokoto)) {
        historyContent.push(rawQuery || chitokoto);
      } else {
        historyIdx -= 1;
      }
    }
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    if (historyContent && historyIdx > 0 && $text.val()) {
      historyIdx -= 1;
    }
    $text.val(historyContent[historyIdx]);
  } else if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (historyContent && historyIdx < historyContent.length-1 && $text.val()) {
      historyIdx += 1;
    }
    $text.val(historyContent[historyIdx]);
  }
});
$text.on("input", () => {
  // commandhelp
  if (!commandMode) {
    return;
  }
  rawQuery = String($text.val());
  suggestionIdx = -1;
  commandHelps[activePart].css({"display": "none"});

  // Filter (dim) non-matching help entries using commandDefs
  filterHelp();

  parts.some((part: string) => {
    const ptc: string = part ? (part == "engine-commands" ? "engine ~ " : part+" ") : "";
    if (rawQuery.startsWith(`/${ptc}`)) {
      commandHelps[part].css({"display": "block"});
      activePart = part;
      return true;
    }
    return false;
  });
});

$(document.body).on("keydown", (event: JQuery.KeyboardEventBase) => {
  if (event.key == "/" && (!$text.is(":focus"))) {
    event.preventDefault();
    $text.trigger("focus");
  }
});
