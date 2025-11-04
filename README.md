# Startup Career Page Scraper

A TypeScript-based web scraper that uses Playwright to find and collect career pages and job listings from Israeli startup companies.

## Features

- 🎭 **Playwright**: Headless browser automation for reliable scraping
- 💾 **SQLite Database**: Stores company data and scraping results using better-sqlite3
- 🔄 **Batch Processing**: Processes companies in batches with configurable delays
- 📊 **Progress Tracking**: Tracks scraping status (pending, success, failed)
- 🎯 **Smart Career Page Detection**: Looks for common career page patterns and keywords
- 🔍 **Job Listing Scraper**: Extracts actual job postings from career pages
- 🏷️ **Keyword Filtering**: Filter jobs by keywords (Python, React, Senior, etc.)
- 🤖 **Multi-Platform Support**: Handles Greenhouse, Lever, Workable, Ashby, and custom career pages
- 🔎 **Search Utility**: Query scraped jobs by keywords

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

### Step 1: Scrape Career Pages

First, find the career pages for all companies:

```bash
npm run dev
```

This will:
1. Load companies from `companies.json`
2. Visit each company website
3. Find their career page URL
4. Store results in the database

### Step 2: Scrape Job Listings

Now scrape actual job postings from the career pages:

```bash
# Scrape all jobs
npm run scrape-jobs

# Scrape jobs with keyword filtering
npm run scrape-jobs -- -k Python React Senior

# Scrape with custom batch size and delay
npm run scrape-jobs -- -k Backend -b 20 -d 2000
```

**Options:**
- `-k, --keywords <words...>` - Filter jobs by keywords
- `-b, --batch <number>` - Number of companies to process (default: 10)
- `-d, --delay <ms>` - Delay between requests in milliseconds (default: 3000)

### Step 3: Search Jobs

Search through scraped jobs in the database:

```bash
# Search for Python jobs
npm run search -- Python

# Search for Senior Backend roles
npm run search -- Senior Backend

# Search for React TypeScript positions
npm run search -- React TypeScript
```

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

## Examples

### Example 1: Find all Python jobs

```bash
# Step 1: Scrape career pages (one-time)
npm run dev

# Step 2: Scrape Python jobs
npm run scrape-jobs -- -k Python

# Step 3: Search results
npm run search -- Python
```

### Example 2: Find Senior Backend roles

```bash
npm run scrape-jobs -- -k Senior Backend Engineer
npm run search -- Senior Backend
```

### Example 3: Find ML/AI positions

```bash
npm run scrape-jobs -- -k "Machine Learning" AI "Data Science"
npm run search -- Machine Learning
```

## Output

The scraper creates a `careers.db` SQLite database with all results. You can query it using any SQLite client:

```bash
# View all companies with career pages
sqlite3 careers.db "SELECT name, career_page FROM companies WHERE status = 'success';"

# View all jobs
sqlite3 careers.db "SELECT c.name, j.title, j.location FROM job_listings j JOIN companies c ON j.company_id = c.id;"

# Search for specific jobs
sqlite3 careers.db "SELECT * FROM job_listings WHERE title LIKE '%Python%';"
```

## Project Structure

```
├── src/
│   ├── index.ts       # Main entry point - scrape career pages
│   ├── scrapeJobs.ts  # Job listing scraper with keyword filtering
│   ├── searchJobs.ts  # Search utility for querying jobs
│   ├── database.ts    # Database manager and schema
│   ├── scraper.ts     # Career page scraper logic
│   └── jobScraper.ts  # Job listing extraction logic
├── companies.json     # Input data (326 Israeli startups)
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
