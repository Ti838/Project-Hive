// Link preview scraper with SSRF guard for social feed URL cards.

import { validateScrapeTargetUrl } from './posts.shared.js';

export async function scrapeMetadata(req, res) {
  try {
    const check = validateScrapeTargetUrl(req.query?.url);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const { targetUrl, hostname } = check;
    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return res.status(422).json({ error: 'Failed to fetch the target URL' });
    }

    const html = await response.text();

    const getMetaTagContent = (htmlStr, propertyOrName) => {
      const regex = new RegExp(`<meta[^>]*(?:property|name)=["']${propertyOrName}["'][^>]*content=["']([^"']*)["']`, 'i');
      const match = htmlStr.match(regex);
      if (match) return match[1];

      const altRegex = new RegExp(`<meta[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${propertyOrName}["']`, 'i');
      const altMatch = htmlStr.match(altRegex);
      return altMatch ? altMatch[1] : null;
    };

    let title = getMetaTagContent(html, 'og:title') || getMetaTagContent(html, 'twitter:title');
    if (!title) {
      const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
      title = titleMatch ? titleMatch[1] : '';
    }

    const description =
      getMetaTagContent(html, 'og:description') ||
      getMetaTagContent(html, 'description') ||
      getMetaTagContent(html, 'twitter:description') ||
      '';
    let image = getMetaTagContent(html, 'og:image') || getMetaTagContent(html, 'twitter:image') || '';

    if (image && !/^https?:\/\//i.test(image)) {
      try {
        const base = new URL(targetUrl);
        image = new URL(image, base.origin).href;
      } catch { /* keep relative image fallback */ }
    }

    res.json({
      title: title?.trim() || hostname,
      description: description?.trim() || '',
      image: image || '',
      url: targetUrl,
      domain: hostname,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to scrape metadata: ' + err.message });
  }
}
