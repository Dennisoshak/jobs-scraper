import Database from 'better-sqlite3';
import path from 'path';

export interface Company {
  id?: number;
  name: string;
  location: string;
  website: string;
  career_page?: string;
  scraped_at?: string;
  status?: string;
  error_message?: string;
}

export interface JobListing {
  id?: number;
  company_id: number;
  title: string;
  location?: string;
  department?: string;
  job_url?: string;
  description?: string;
  scraped_at?: string;
}

export class DatabaseManager {
  private db: Database.Database;

  constructor(dbPath: string = './careers.db') {
    this.db = new Database(dbPath);
    this.initializeTables();
  }

  private initializeTables(): void {
    // Create companies table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS companies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        location TEXT,
        website TEXT NOT NULL UNIQUE,
        career_page TEXT,
        scraped_at TEXT,
        status TEXT DEFAULT 'pending',
        error_message TEXT
      )
    `);

    // Create job_listings table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS job_listings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company_id INTEGER NOT NULL,
        title TEXT NOT NULL,
        location TEXT,
        department TEXT,
        job_url TEXT,
        description TEXT,
        scraped_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(id)
      )
    `);

    // Create indexes for better query performance
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_companies_status ON companies(status);
      CREATE INDEX IF NOT EXISTS idx_job_listings_company_id ON job_listings(company_id);
    `);
  }

  insertCompany(company: Company): number {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO companies (name, location, website, status)
      VALUES (?, ?, ?, 'pending')
    `);
    const result = stmt.run(company.name, company.location, company.website);
    return result.lastInsertRowid as number;
  }

  updateCompanyCareerPage(
    website: string,
    careerPage: string,
    status: string = 'success',
    errorMessage?: string
  ): void {
    const stmt = this.db.prepare(`
      UPDATE companies
      SET career_page = ?,
          scraped_at = datetime('now'),
          status = ?,
          error_message = ?
      WHERE website = ?
    `);
    stmt.run(careerPage, status, errorMessage || null, website);
  }

  insertJobListing(job: JobListing): number {
    const stmt = this.db.prepare(`
      INSERT INTO job_listings (company_id, title, location, department, job_url, description)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      job.company_id,
      job.title,
      job.location || null,
      job.department || null,
      job.job_url || null,
      job.description || null
    );
    return result.lastInsertRowid as number;
  }

  getCompanyByWebsite(website: string): Company | undefined {
    const stmt = this.db.prepare('SELECT * FROM companies WHERE website = ?');
    return stmt.get(website) as Company | undefined;
  }

  getPendingCompanies(limit: number = 10): Company[] {
    const stmt = this.db.prepare(`
      SELECT * FROM companies
      WHERE status = 'pending'
      LIMIT ?
    `);
    return stmt.all(limit) as Company[];
  }

  getAllCompanies(): Company[] {
    const stmt = this.db.prepare('SELECT * FROM companies ORDER BY name');
    return stmt.all() as Company[];
  }

  getJobListingsByCompany(companyId: number): JobListing[] {
    const stmt = this.db.prepare(`
      SELECT * FROM job_listings
      WHERE company_id = ?
      ORDER BY scraped_at DESC
    `);
    return stmt.all(companyId) as JobListing[];
  }

  getStats(): { total: number; pending: number; success: number; failed: number } {
    const stmt = this.db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
      FROM companies
    `);
    return stmt.get() as { total: number; pending: number; success: number; failed: number };
  }

  getCompaniesWithCareerPages(limit?: number): Company[] {
    const sql = limit
      ? `SELECT * FROM companies WHERE status = 'success' AND career_page IS NOT NULL LIMIT ?`
      : `SELECT * FROM companies WHERE status = 'success' AND career_page IS NOT NULL`;
    
    const stmt = this.db.prepare(sql);
    return (limit ? stmt.all(limit) : stmt.all()) as Company[];
  }

  getTotalJobCount(): number {
    const stmt = this.db.prepare('SELECT COUNT(*) as count FROM job_listings');
    const result = stmt.get() as { count: number };
    return result.count;
  }

  searchJobs(keywords: string[], limit: number = 100): JobListing[] {
    if (keywords.length === 0) {
      const stmt = this.db.prepare(`
        SELECT * FROM job_listings
        ORDER BY scraped_at DESC
        LIMIT ?
      `);
      return stmt.all(limit) as JobListing[];
    }

    // Build LIKE conditions for each keyword
    const conditions = keywords.map(() => 
      '(title LIKE ? OR description LIKE ? OR department LIKE ?)'
    ).join(' OR ');

    const params: string[] = [];
    keywords.forEach(keyword => {
      const pattern = `%${keyword}%`;
      params.push(pattern, pattern, pattern);
    });
    params.push(String(limit));

    const stmt = this.db.prepare(`
      SELECT * FROM job_listings
      WHERE ${conditions}
      ORDER BY scraped_at DESC
      LIMIT ?
    `);
    
    return stmt.all(...params) as JobListing[];
  }

  getJobsWithCompanyInfo(limit: number = 100): Array<JobListing & { company_name: string; company_website: string }> {
    const stmt = this.db.prepare(`
      SELECT 
        j.*,
        c.name as company_name,
        c.website as company_website
      FROM job_listings j
      JOIN companies c ON j.company_id = c.id
      ORDER BY j.scraped_at DESC
      LIMIT ?
    `);
    return stmt.all(limit) as Array<JobListing & { company_name: string; company_website: string }>;
  }

  close(): void {
    this.db.close();
  }
}
