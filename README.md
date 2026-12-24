# Tokki Daily

A NewJeans news site that updates itself. No installs, no paid services.

## Put it online (once)
1. Make a free account at github.com and create a new **public** repository.
2. Click **uploading an existing file** and drag in everything inside this folder, including the `.github` folder.
3. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Open **Actions > Update the news > Run workflow**. When it turns green, your link is on that page.

After that it checks for news about every 15 minutes, even with your PC off.

## Files
- `update.ps1` gets the news. The list of feeds is at the top.
- `site/members.js` has the "where they are now" lines, colours and comeback info. Edit these by hand.
- `picks.txt` is where you paste links to photos or articles the site missed.
- `site/style.css` is the look, `site/app.js` puts the stories on the page.
- `.github/workflows/update.yml` is the schedule.

To try it on your PC, open `site/index.html`. To fetch news by hand, right click `update.ps1` and choose Run with PowerShell.
