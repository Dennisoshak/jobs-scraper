import { chromium, Browser, Page } from 'playwright';
import { DatabaseManager, Company } from './database';

export class CareerPageScraper {
  private db: DatabaseManager;
  private browser: Browser | null = null;

  constructor(db: DatabaseManager) {
    this.db = db;
  }

  async initialize(): Promise<void> {
    this.browser = await chromium.launch({
      headless: true,
    });
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
    }
  }

  private async findCareerPage(page: Page, baseUrl: string): Promise<string | null> {
    try {
      // Common career page patterns
      const careerKeywords = [
        'careers',
        'jobs',
        'join',
        'join-us',
        'work-with-us',
        'opportunities',
        'positions',
        'hiring',
        'team',
        'about/careers',
        'company/careers',
      ];

      // Try to find career page link on the homepage
      const links = await page.$$eval('a[href]', (anchors) =>
        anchors.map((a) => ({
          href: a.getAttribute('href') || '',
          text: a.textContent?.toLowerCase() || '',
        }))
      );

      // Look for career-related links
      for (const link of links) {
        const href = link.href.toLowerCase();
        const text = link.text.toLowerCase();

        for (const keyword of careerKeywords) {
          if (href.includes(keyword) || text.includes(keyword)) {
            // Convert relative URLs to absolute
            let careerUrl = link.href;
            if (careerUrl.startsWith('/')) {
              const url = new URL(baseUrl);
              careerUrl = `${url.protocol}//${url.host}${careerUrl}`;
            } else if (!careerUrl.startsWith('http')) {
              careerUrl = `${baseUrl}/${careerUrl}`;
            }
            return careerUrl;
          }
        }
      }

      // Try common career page URLs directly
      const url = new URL(baseUrl);
      const commonPaths = ['/careers', '/jobs', '/join-us', '/about/careers'];
      
      for (const path of commonPaths) {
        const testUrl = `${url.protocol}//${url.host}${path}`;
        try {
          const response = await page.goto(testUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
          if (response && response.ok()) {
            return testUrl;
          }
        } catch (e) {
          // Continue to next path
        }
      }

      return null;
    } catch (error) {
      console.error(`Error finding career page: ${error}`);
      return null;
    }
  }

  async scrapeCompany(company: Company): Promise<void> {
    if (!this.browser) {
      throw new Error('Browser not initialized. Call initialize() first.');
    }

    const page = await this.browser.newPage();
    
    try {
      console.log(`\nScraping: ${company.name} (${company.website})`);

      // Navigate to company website
      const response = await page.goto(company.website, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });

      if (!response || !response.ok()) {
        throw new Error(`Failed to load website: ${response?.status()}`);
      }

      // Find career page
      const careerPage = await this.findCareerPage(page, company.website);

      if (careerPage) {
        console.log(`  ✓ Found career page: ${careerPage}`);
        this.db.updateCompanyCareerPage(company.website, careerPage, 'success');
      } else {
        console.log(`  ✗ No career page found`);
        this.db.updateCompanyCareerPage(
          company.website,
          '',
          'failed',
          'No career page found'
        );
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`  ✗ Error: ${errorMessage}`);
      this.db.updateCompanyCareerPage(company.website, '', 'failed', errorMessage);
    } finally {
      await page.close();
    }
  }

  async scrapeAll(batchSize: number = 5, delayMs: number = 2000): Promise<void> {
    let pendingCompanies = this.db.getPendingCompanies(batchSize);

    while (pendingCompanies.length > 0) {
      console.log(`\n=== Processing batch of ${pendingCompanies.length} companies ===`);

      for (const company of pendingCompanies) {
        await this.scrapeCompany(company);
        
        // Add delay between requests to be respectful
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }

      // Get next batch
      pendingCompanies = this.db.getPendingCompanies(batchSize);
    }

    // Print final stats
    const stats = this.db.getStats();
    console.log('\n=== Scraping Complete ===');
    console.log(`Total companies: ${stats.total}`);
    console.log(`Successful: ${stats.success}`);
    console.log(`Failed: ${stats.failed}`);
    console.log(`Pending: ${stats.pending}`);
  }
}
