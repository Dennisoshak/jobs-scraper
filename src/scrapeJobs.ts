import { chromium } from 'playwright';
import { DatabaseManager } from './database';
import { JobListingScraper } from './jobScraper';

async function main() {
  // Parse command line arguments for keywords
  const args = process.argv.slice(2);
  const keywords: string[] = [];
  let batchSize = 10;
  let delayMs = 3000;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--keywords' || args[i] === '-k') {
      // Next arguments until another flag are keywords
      i++;
      while (i < args.length && !args[i].startsWith('-')) {
        keywords.push(args[i]);
        i++;
      }
      i--; // Back up one since the loop will increment
    } else if (args[i] === '--batch' || args[i] === '-b') {
      batchSize = parseInt(args[++i]) || 10;
    } else if (args[i] === '--delay' || args[i] === '-d') {
      delayMs = parseInt(args[++i]) || 3000;
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log(`
Usage: npm run scrape-jobs [options]

Options:
  -k, --keywords <words...>   Filter jobs by keywords (e.g., "Python" "Senior" "Backend")
  -b, --batch <number>        Number of companies to process (default: 10)
  -d, --delay <ms>            Delay between requests in milliseconds (default: 3000)
  -h, --help                  Show this help message

Examples:
  npm run scrape-jobs
  npm run scrape-jobs -k Python React Senior
  npm run scrape-jobs -k Backend -b 20 -d 2000
      `);
      process.exit(0);
    }
  }

  console.log('🚀 Starting Job Listing Scraper\n');

  // Initialize database
  const db = new DatabaseManager('./careers.db');
  console.log('✓ Database initialized');

  // Check if we have companies with career pages
  const companiesWithCareerPages = db.getCompaniesWithCareerPages();
  if (companiesWithCareerPages.length === 0) {
    console.log('\n⚠️  No companies with career pages found!');
    console.log('Please run the career page scraper first:');
    console.log('  npm run dev');
    db.close();
    process.exit(1);
  }

  console.log(`✓ Found ${companiesWithCareerPages.length} companies with career pages`);

  if (keywords.length > 0) {
    console.log(`\n🔍 Keyword filters: ${keywords.join(', ')}`);
  } else {
    console.log('\n📋 No keyword filters - will collect all jobs');
  }

  console.log(`⚙️  Batch size: ${batchSize} companies`);
  console.log(`⏱️  Delay: ${delayMs}ms between requests\n`);

  // Initialize browser
  const browser = await chromium.launch({
    headless: true,
  });
  console.log('✓ Browser initialized\n');

  try {
    // Initialize job scraper
    const jobScraper = new JobListingScraper(db, browser, {
      keywords: keywords.length > 0 ? keywords : undefined,
      minMatchScore: 1,
    });

    // Start scraping jobs
    console.log('🔍 Starting to scrape job listings...\n');
    await jobScraper.scrapeAllJobs(batchSize, delayMs);

    // Show some sample results
    console.log('\n📊 Sample Results:');
    const sampleJobs = db.getJobsWithCompanyInfo(10);
    
    if (sampleJobs.length > 0) {
      console.log('\nTop 10 jobs found:');
      sampleJobs.forEach((job, index) => {
        console.log(`\n${index + 1}. ${job.title}`);
        console.log(`   Company: ${job.company_name}`);
        if (job.location) console.log(`   Location: ${job.location}`);
        if (job.department) console.log(`   Department: ${job.department}`);
        if (job.job_url) console.log(`   URL: ${job.job_url}`);
      });
    }

    // Show keyword search results if keywords were provided
    if (keywords.length > 0) {
      console.log(`\n\n🎯 Jobs matching keywords (${keywords.join(', ')}):`)
      const matchingJobs = db.searchJobs(keywords, 20);
      console.log(`Found ${matchingJobs.length} matching jobs\n`);
      
      matchingJobs.slice(0, 10).forEach((job, index) => {
        console.log(`${index + 1}. ${job.title}`);
        if (job.department) console.log(`   Department: ${job.department}`);
      });
    }

  } finally {
    await browser.close();
    db.close();
    console.log('\n✓ Cleanup complete');
  }
}

// Run the scraper
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
