# Tokki Daily updater: reads news feeds and saves new stories to site/data/news.js
# Runs on GitHub by itself. To run it on your PC: right click > Run with PowerShell

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
[Net.ServicePointManager]::DefaultConnectionLimit = 4   # be polite: 4 at a time per site
Add-Type -AssemblyName System.Net.Http

$dataFile  = Join-Path $PSScriptRoot 'site/data/news.js'
$checkFile = Join-Path $PSScriptRoot 'site/data/checked.js'
$agent     = 'Mozilla/5.0 (compatible; TokkiDaily/1.0; RSS reader)'
$keepDays  = 400
$keepMax   = 700
$now       = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()

# ---------- 1. where the news comes from (add or remove lines here) ----------
$members = 'Minji', 'Hanni', 'Danielle', 'Haerin', 'Hyein'
$google  = 'https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q='
$bing    = 'https://www.bing.com/news/search?format=rss&setlang=en-us&cc=us&q='

$feeds = @(
  "${google}NewJeans+when:7d"
  "${google}NewJeans+(comeback+OR+album+OR+song+OR+leak)+when:30d"
  "${google}NewJeans+(lawsuit+OR+court+OR+legal)+when:30d"
  "${bing}NewJeans"
  "${bing}NewJeans+comeback+album"
  "${bing}NewJeans+lawsuit"
  "${bing}NewJeans+photos"
  'https://www.soompi.com/feed'
  'https://www.koreaboo.com/feed/'
  'https://www.koreaherald.com/rss/newsAll'
  'https://www.youtube.com/feeds/videos.xml?channel_id=UCMki_UkHb4qSc0qyEcOHHJw'
)
foreach ($m in $members) {
  $feeds += "${google}NewJeans+$m+when:90d"
  $feeds += "${bing}NewJeans+$m"
  $feeds += "${bing}NewJeans+$m+photos"
}

# ---------- 2. small helpers ----------
function Get-Child($node, $name) {
  $node.SelectSingleNode("*[local-name()='$name']")
}
function Get-Text($node, $name) {
  $child = Get-Child $node $name
  if ($child) { $child.InnerText } else { '' }
}
function Format-Plain($text) {
  $text = [Net.WebUtility]::HtmlDecode($text) -replace '<[^>]+>', ' '
  ([Net.WebUtility]::HtmlDecode($text) -replace '\s+', ' ').Trim()
}
function Get-Topic($text) {
  if ($text -match '\b(lawsuits?|sue[sd]?|suing|court|legal|judge|ruling|trial|appeals?|complaints?|damages|injunction|malicious|police|prosecut\w*|dispute|breach)\b') { return 'legal' }
  if ($text -match '\b(photos?|pictures?|pictorial|selfies?|airport|magazine|cover|vogue|elle|bazaar|ambassador|campaign|fashion|outfit|visuals?|instagram|photoshoot)\b') { return 'photos' }
  if ($text -match '\b(comeback|albums?|singles?|songs?|tracks?|teaser|leak(s|ed)?|music|release[sd]?|solo|duo|concert|tour|billboard|charts?|spotify|streams?)\b') { return 'music' }
  'news'
}
function Get-Pages($urls) {
  # Downloads many pages at the same time. Returns a table of url -> bytes
  $handler = New-Object Net.Http.HttpClientHandler
  $handler.MaxConnectionsPerServer = 4
  $handler.AutomaticDecompression = [Net.DecompressionMethods]'GZip, Deflate'
  $client = New-Object Net.Http.HttpClient $handler
  $client.Timeout = [TimeSpan]::FromSeconds(25)
  [void]$client.DefaultRequestHeaders.TryAddWithoutValidation('User-Agent', $agent)
  $jobs = @{}
  foreach ($u in $urls) { $jobs[$u] = $client.GetByteArrayAsync($u) }
  $pages = @{}
  foreach ($u in $urls) {
    try { $pages[$u] = $jobs[$u].GetAwaiter().GetResult() } catch { Write-Host "Skipped (not answering): $u" }
  }
  $client.Dispose()
  $pages
}
function Find-Image($bytes) {
  # Uses the preview picture the article itself offers for sharing
  $html = [Text.Encoding]::UTF8.GetString($bytes)
  foreach ($tag in [regex]::Matches($html, '<meta[^>]+>')) {
    if ($tag.Value -match '(property|name)=["'']og:image["'']' -and $tag.Value -match 'content=["'']([^"'']+)') {
      $img = [Net.WebUtility]::HtmlDecode($Matches[1])
      if ($img -match '^https?:\/\/' -and $img -notmatch 'logo|default|placeholder') { return $img -replace '^http:', 'https:' }
    }
  }
  ''
}

# ---------- 3. load the stories we already have ----------
$stories = @{}
if (Test-Path $dataFile) {
  $json = [IO.File]::ReadAllText($dataFile) -replace '^window\.NEWS = ', '' -replace ';\s*$', ''
  $saved = ConvertFrom-Json $json
  foreach ($s in $saved) { $stories[$s.id] = $s }
}

# ---------- 4. read every feed ----------
$worked = 0
$added = 0
$pages = Get-Pages $feeds
foreach ($feed in $feeds) {
  if (-not $pages[$feed]) { continue }
  try {
    $xml = New-Object Xml.XmlDocument
    $xml.XmlResolver = $null
    $xml.Load((New-Object IO.MemoryStream (,$pages[$feed])))
    $worked++
  } catch {
    Write-Host "Skipped (not a readable feed): $feed"
    continue
  }

  foreach ($item in $xml.SelectNodes("//*[local-name()='item' or local-name()='entry']")) {
    try {
      $isVideo = $feed -like '*youtube.com*'
      $title   = Format-Plain (Get-Text $item 'title')
      $about   = Format-Plain (Get-Text $item 'description')
      $link    = Get-Text $item 'link'
      $source  = Get-Text $item 'source'
      $image   = ''

      if ($isVideo) {
        $id     = Get-Text $item 'videoId'
        $link   = "https://www.youtube.com/watch?v=$id"
        $image  = "https://i.ytimg.com/vi/$id/hqdefault.jpg"
        $source = 'NewJeans on YouTube'
        $about  = ''
        $date   = Get-Text $item 'published'
      } else {
        $date = Get-Text $item 'pubDate'
      }

      if ($feed -like '*news.google.com*') {
        if ($source -and $title.EndsWith(" - $source")) { $title = $title.Substring(0, $title.Length - $source.Length - 3) }
        $about = ''
      }
      if ($feed -like '*bing.com*') {
        if ($link -match '[?&]url=([^&]+)') { $link = [Uri]::UnescapeDataString($Matches[1]) }
        $source = $source -replace ' on MSN$', ''
        $image  = Get-Text $item 'Image'
        if ($image) { $image = $image -replace '^http:', 'https:' }
      }
      if (-not $source) { $source = ([Uri]$link).Host -replace '^www\.', '' }

      # keep it only if it is really about them
      $text = "$title $about"
      if (-not $isVideo -and $text -cnotmatch 'NewJeans|NEWJEANS|Newjeans|NJZ|Danielle Marsh|Min Hee[- ]?[Jj]in') { continue }
      if ($link -notmatch '^https?://' -or -not $title) { continue }

      $when = [DateTimeOffset]::Parse($date, [Globalization.CultureInfo]::InvariantCulture).ToUnixTimeSeconds()
      if ($when -gt $now) { $when = $now }
      if ($when -lt $now - $keepDays * 86400) { continue }

      # same headline from the same outlet = same story
      $id = ("$title|$source".ToLowerInvariant() -replace '[^\p{L}\p{Nd}|]', '')
      if ($stories.ContainsKey($id)) {
        if ($image -and -not $stories[$id].image) { $stories[$id].image = $image }
        continue
      }

      $who = @($members | Where-Object { $title -match "\b$_\b" -or ($_ -eq 'Minji' -and $title -match '\bMin-ji\b') })
      $topic = if ($isVideo) { 'video' } else { Get-Topic $title }
      $stories[$id] = [pscustomobject]@{
        id = $id; title = $title; about = $about; link = $link; source = $source
        image = $image; time = $when; topic = $topic; who = $who
        rumour = [bool]($title -match '\b(leak(s|ed)?|rumou?red|reportedly|speculation|allegedly)\b')
        looked = [bool]$image
      }
      $added++
    } catch { Write-Host "Skipped one broken entry in $feed" }
  }
}
if ($worked -eq 0) { throw 'No feed answered, so nothing was changed.' }

# ---------- 5. find missing pictures (up to 40 articles each run) ----------
$need = @($stories.Values | Where-Object { -not $_.looked -and -not $_.image -and $_.link -notmatch 'news\.google\.com|msn\.com' } |
  Sort-Object time -Descending | Select-Object -First 40)
$pages = Get-Pages @($need | ForEach-Object { $_.link } | Select-Object -Unique)
foreach ($s in $need) {
  if ($pages[$s.link]) { $s.image = Find-Image $pages[$s.link] }
  $s.looked = $true
}

# ---------- 6. save, newest first ----------
$oldest = $now - $keepDays * 86400
$list = @($stories.Values | Where-Object { $_.time -ge $oldest } | Sort-Object @{e='time';Descending=$true}, id | Select-Object -First $keepMax)
$utf8 = New-Object Text.UTF8Encoding $false
$json = ConvertTo-Json -InputObject $list -Depth 4 -Compress
[IO.File]::WriteAllText($dataFile, "window.NEWS = $json;", $utf8)
[IO.File]::WriteAllText($checkFile, "window.CHECKED = $now;", $utf8)
Write-Host "$worked of $($feeds.Count) feeds answered. $added new stories, $($list.Count) saved."
