import { Browser, Page } from 'playwright';
import { DatabaseManager, Company, JobListing } from './database';

export interface JobScraperOptions {
  keywords?: string[];
  minMatchScore?: number;
}

interface ScrapedJob {
  title: string;
  location?: string;
  department?: string;
  job_url?: string;
  description?: string;
}

export class JobListingScraper {
  private db: DatabaseManager;
  private browser: Browser;
  private options: JobScraperOptions;

  constructor(db: DatabaseManager, browser: Browser, options: JobScraperOptions = {}) {
    this.db = db;
    this.browser = browser;
    this.options = {
      keywords: options.keywords || [],
      minMatchScore: options.minMatchScore || 0,
    };
  }

  /**
   * Check if a job matches the keyword filters
   */
  private matchesKeywords(job: ScrapedJob): { matches: boolean; score: number } {
    if (!this.options.keywords || this.options.keywords.length === 0) {
      return { matches: true, score: 0 };
    }

    const searchText = `${job.title} ${job.description || ''} ${job.department || ''}`.toLowerCase();
    let score = 0;

    for (const keyword of this.options.keywords) {
      const keywordLower = keyword.toLowerCase();
      if (searchText.includes(keywordLower)) {
        // Title matches are worth more
        if (job.title.toLowerCase().includes(keywordLower)) {
          score += 2;
        } else {
          score += 1;
        }
      }
    }

    const matches = score >= (this.options.minMatchScore || 1);
    return { matches, score };
  }

  /**
   * Detect the career page platform
   */
  private async detectPlatform(page: Page): Promise<string> {
    const url = page.url().toLowerCase();
    const content = await page.content();

    if (url.includes('greenhouse.io') || content.includes('greenhouse')) {
      return 'greenhouse';
    }
    if (url.includes('lever.co') || content.includes('lever-frame')) {
      return 'lever';
    }
    if (url.includes('workable.com') || content.includes('workable')) {
      return 'workable';
    }
    if (url.includes('ashbyhq.com') || content.includes('ashby')) {
      return 'ashby';
    }
    if (url.includes('breezy.hr')) {
      return 'breezy';
    }
    if (url.includes('recruitee.com')) {
      return 'recruitee';
    }

    return 'custom';
  }

  /**
   * Scrape jobs from Greenhouse
   */
  private async scrapeGreenhouse(page: Page): Promise<ScrapedJob[]> {
    try {
      await page.waitForSelector('.opening', { timeout: 5000 }).catch(() => null);

      return await page.$$eval('.opening', (elements) =>
        elements.map((el) => {
          const titleEl = el.querySelector('a');
          const locationEl = el.querySelector('.location');
          const departmentEl = el.querySelector('.department');

          return {
            title: titleEl?.textContent?.trim() || '',
            location: locationEl?.textContent?.trim(),
            department: departmentEl?.textContent?.trim(),
            job_url: titleEl?.getAttribute('href') || undefined,
            description: undefined,
          };
        })
      );
    } catch (error) {
      console.error('Error scraping Greenhouse:', error);
      return [];
    }
  }

  /**
   * Scrape jobs from Lever
   */
  private async scrapeLever(page: Page): Promise<ScrapedJob[]> {
    try {
      await page.waitForSelector('.posting', { timeout: 5000 }).catch(() => null);

      return await page.$$eval('.posting', (elements) =>
        elements.map((el) => {
          const titleEl = el.querySelector('.posting-title h5');
          const locationEl = el.querySelector('.posting-categories .location');
          const departmentEl = el.querySelector('.posting-categories .department');
          const linkEl = el.querySelector('a.posting-btn-submit');

          return {
            title: titleEl?.textContent?.trim() || '',
            location: locationEl?.textContent?.trim(),
            department: departmentEl?.textContent?.trim(),
            job_url: linkEl?.getAttribute('href') || undefined,
            description: undefined,
          };
        })
      );
    } catch (error) {
      console.error('Error scraping Lever:', error);
      return [];
    }
  }

  /**
   * Scrape jobs from Workable
   */
  private async scrapeWorkable(page: Page): Promise<ScrapedJob[]> {
    try {
      await page.waitForSelector('[data-ui="job"]', { timeout: 5000 }).catch(() => null);

      return await page.$$eval('[data-ui="job"]', (elements) =>
        elements.map((el) => {
          const titleEl = el.querySelector('h3');
          const locationEl = el.querySelector('[data-ui="job-location"]');
          const linkEl = el.querySelector('a');

          return {
            title: titleEl?.textContent?.trim() || '',
            location: locationEl?.textContent?.trim(),
            department: undefined,
            job_url: linkEl?.getAttribute('href') || undefined,
            description: undefined,
          };
        })
      );
    } catch (error) {
      console.error('Error scraping Workable:', error);
      return [];
    }
  }

  /**
   * Generic scraper for custom career pages
   */
  private async scrapeGeneric(page: Page): Promise<ScrapedJob[]> {
    try {
      // Try to find job listings using common patterns
      const jobs: ScrapedJob[] = [];

      // Look for common job listing selectors
      const selectors = [
        'a[href*="job"]',
        'a[href*="position"]',
        'a[href*="career"]',
        '.job-listing',
        '.position',
        '.career-opening',
        '[class*="job"]',
        '[class*="position"]',
      ];

      for (const selector of selectors) {
        try {
          const elements = await page.$$(selector);
          if (elements.length > 0) {
            const extractedJobs = await page.$$eval(selector, (els) => {
              const results: Array<{
                title: string;
                location?: string;
                department?: string;
                job_url?: string;
                description?: string;
              }> = [];

              for (const el of els) {
                const text = el.textContent?.trim() || '';
                const href = el.getAttribute('href');

                // Filter out navigation links and very short text
                if (text.length < 10 || text.length > 200) continue;
                if (!text.match(/[a-z]/i)) continue; // Must contain letters

                results.push({
                  title: text,
                  location: undefined,
                  department: undefined,
                  job_url: href || undefined,
                  description: undefined,
                });
              }

              return results;
            });

            if (extractedJobs.length > 0) {
              jobs.push(...extractedJobs);
              break; // Found jobs, stop trying other selectors
            }
          }
        } catch (e) {
          // Continue to next selector
        }
      }

      // Deduplicate by title
      const uniqueJobs = Array.from(
        new Map(jobs.map((job) => [job.title, job])).values()
      );

      return uniqueJobs.slice(0, 50); // Limit to 50 jobs to avoid noise
    } catch (error) {
      console.error('Error in generic scraper:', error);
      return [];
    }
  }

  /**
   * Scrape jobs from a career page
   */
  private async scrapeJobsFromPage(page: Page, careerUrl: string): Promise<ScrapedJob[]> {
    try {
      console.log(`  → Visiting career page...`);
      const response = await page.goto(careerUrl, {
        waitUntil: 'domcontentloaded',
        timeout: 30000,
      });

      if (!response || !response.ok()) {
        console.log(`  ✗ Failed to load career page: ${response?.status()}`);
        return [];
      }

      // Wait a bit for dynamic content
      await page.waitForTimeout(2000);

      // Detect platform
      const platform = await this.detectPlatform(page);
      console.log(`  → Detected platform: ${platform}`);

      let jobs: ScrapedJob[] = [];

      // Scrape based on platform
      switch (platform) {
        case 'greenhouse':
          jobs = await this.scrapeGreenhouse(page);
          break;
        case 'lever':
          jobs = await this.scrapeLever(page);
          break;
        case 'workable':
          jobs = await this.scrapeWorkable(page);
          break;
        default:
          jobs = await this.scrapeGeneric(page);
      }

      console.log(`  → Found ${jobs.length} job listings`);

      // Filter by keywords if specified
      if (this.options.keywords && this.options.keywords.length > 0) {
        const filteredJobs = jobs.filter((job) => {
          const { matches, score } = this.matchesKeywords(job);
          if (matches) {
            console.log(`    ✓ Match (score: ${score}): ${job.title}`);
          }
          return matches;
        });
        console.log(`  → ${filteredJobs.length} jobs match keywords`);
        return filteredJobs;
      }

      return jobs;
    } catch (error) {
      console.error(`  ✗ Error scraping jobs:`, error);
      return [];
    }
  }

  /**
   * Scrape jobs for a single company
   */
  async scrapeCompanyJobs(company: Company): Promise<void> {
    if (!company.career_page || company.status !== 'success') {
      console.log(`\n⊘ Skipping ${company.name} - no career page found`);
      return;
    }

    const page = await this.browser.newPage();

    try {
      console.log(`\n📋 Scraping jobs: ${company.name}`);
      console.log(`   Career page: ${company.career_page}`);

      const jobs = await this.scrapeJobsFromPage(page, company.career_page);

      if (jobs.length > 0) {
        // Save jobs to database
        for (const job of jobs) {
          // Make URLs absolute
          let jobUrl = job.job_url;
          if (jobUrl && !jobUrl.startsWith('http')) {
            const baseUrl = new URL(company.career_page);
            if (jobUrl.startsWith('/')) {
              jobUrl = `${baseUrl.protocol}//${baseUrl.host}${jobUrl}`;
            } else {
              jobUrl = `${company.career_page}/${jobUrl}`;
            }
          }

          this.db.insertJobListing({
            company_id: company.id!,
            title: job.title,
            location: job.location,
            department: job.department,
            job_url: jobUrl,
            description: job.description,
          });
        }
        console.log(`  ✓ Saved ${jobs.length} jobs to database`);
      } else {
        console.log(`  ⊘ No jobs found`);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`  ✗ Error: ${errorMessage}`);
    } finally {
      await page.close();
    }
  }

  /**
   * Scrape jobs for all companies with career pages
   */
  async scrapeAllJobs(batchSize: number = 3, delayMs: number = 3000): Promise<void> {
    const companies = this.db.getCompaniesWithCareerPages(batchSize);

    if (companies.length === 0) {
      console.log('\n⚠️  No companies with career pages found!');
      console.log('Run the career page scraper first to collect career pages.');
      return;
    }

    console.log(`\n🎯 Starting job scraping for ${companies.length} companies`);
    if (this.options.keywords && this.options.keywords.length > 0) {
      console.log(`🔍 Filtering by keywords: ${this.options.keywords.join(', ')}`);
    }

    for (const company of companies) {
      await this.scrapeCompanyJobs(company);

      // Add delay between requests
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    // Print final stats
    const totalJobs = this.db.getTotalJobCount();
    console.log('\n=== Job Scraping Complete ===');
    console.log(`Total jobs collected: ${totalJobs}`);
  }
}
