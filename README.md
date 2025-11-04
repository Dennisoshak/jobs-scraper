# Startup Career Page Scraper

A TypeScript-based web scraper that uses Playwright to find and collect career pages from Israeli startup companies.

## Features

- 🎭 **Playwright**: Headless browser automation for reliable scraping
- 💾 **SQLite Database**: Stores company data and scraping results using better-sqlite3
- 🔄 **Batch Processing**: Processes companies in batches with configurable delays
- 📊 **Progress Tracking**: Tracks scraping status (pending, success, failed)
- 🎯 **Smart Career Page Detection**: Looks for common career page patterns and keywords

## Setup

1. **Install dependencies**:
```bash
npm install
```

2. **Install Playwright browsers**:
```bash
npx playwright install chromium
```

3. **Ensure `companies.json` exists** in the project root with the following format:
```json
[
  {
    "name": "Company Name",
    "location": "City",
    "website": "https://example.com"
  }
]
```

## Usage

### Run the scraper

```bash
npm start
```

Or for development with ts-node:
```bash
npm run dev
```

### How it works

1. Loads companies from `companies.json`
2. Inserts them into SQLite database (skips duplicates)
3. Processes companies in batches
4. For each company:
   - Visits the company website
   - Searches for career page links (careers, jobs, join-us, etc.)
   - Tests common career page URLs
   - Stores the result in the database
5. Adds a 2-second delay between requests to be respectful

### Database Schema

**companies table**:
- `id`: Primary key
- `name`: Company name
- `location`: Company location
- `website`: Company website (unique)
- `career_page`: Found career page URL
- `scraped_at`: Timestamp of last scrape
- `status`: 'pending', 'success', or 'failed'
- `error_message`: Error details if scraping failed

**job_listings table** (for future use):
- `id`: Primary key
- `company_id`: Foreign key to companies
- `title`: Job title
- `location`: Job location
- `department`: Department/team
- `job_url`: Link to job posting
- `description`: Job description
- `scraped_at`: Timestamp

## Configuration

You can modify scraping behavior in `src/index.ts`:

```typescript
await scraper.scrapeAll(
  5,     // Batch size (companies per batch)
  2000   // Delay in milliseconds between requests
);
```

## Output

The scraper creates a `careers.db` SQLite database with all results. You can query it using any SQLite client:

```bash
sqlite3 careers.db "SELECT name, career_page, status FROM companies WHERE status = 'success';"
```

## Project Structure

```
├── src/
│   ├── index.ts       # Main entry point
│   ├── database.ts    # Database manager and schema
│   └── scraper.ts     # Playwright scraper logic
├── companies.json     # Input data
├── careers.db         # SQLite database (generated)
├── package.json
├── tsconfig.json
└── README.md
```

## Notes

- The scraper runs in headless mode by default
- Respects rate limits with configurable delays
- Handles errors gracefully and logs them to the database
- Can be resumed if interrupted (only processes pending companies)
