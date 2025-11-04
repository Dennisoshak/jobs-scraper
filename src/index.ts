import { DatabaseManager } from './database';
import { CareerPageScraper } from './scraper';
import * as fs from 'fs';
import * as path from 'path';

interface CompanyData {
  name: string;
  location: string;
  website: string;
}

async function main() {
  console.log('🚀 Starting Career Page Scraper\n');

  // Initialize database
  const db = new DatabaseManager('./careers.db');
  console.log('✓ Database initialized');

  // Load companies from JSON
  const companiesPath = path.join(__dirname, '../companies.json');
  
  if (!fs.existsSync(companiesPath)) {
    console.error('❌ companies.json not found!');
    console.log('Please ensure companies.json exists in the project root.');
    process.exit(1);
  }

  const companiesData: CompanyData[] = JSON.parse(
    fs.readFileSync(companiesPath, 'utf-8')
  );
  console.log(`✓ Loaded ${companiesData.length} companies from JSON\n`);

  // Insert companies into database
  let newCompanies = 0;
  for (const company of companiesData) {
    const existing = db.getCompanyByWebsite(company.website);
    if (!existing) {
      db.insertCompany(company);
      newCompanies++;
    }
  }
  console.log(`✓ Added ${newCompanies} new companies to database`);

  // Show current stats
  const stats = db.getStats();
  console.log(`\n📊 Current Status:`);
  console.log(`   Total: ${stats.total}`);
  console.log(`   Pending: ${stats.pending}`);
  console.log(`   Success: ${stats.success}`);
  console.log(`   Failed: ${stats.failed}`);

  // Initialize scraper
  const scraper = new CareerPageScraper(db);
  await scraper.initialize();
  console.log('\n✓ Browser initialized');

  try {
    // Start scraping
    console.log('\n🔍 Starting to scrape career pages...\n');
    await scraper.scrapeAll(5, 2000); // Process 5 at a time with 2s delay
  } finally {
    await scraper.close();
    db.close();
    console.log('\n✓ Cleanup complete');
  }
}

// Run the scraper
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
