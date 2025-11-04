import { DatabaseManager } from './database';

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
🔍 Job Search Utility

Usage: npm run search -- <keywords...>

Examples:
  npm run search -- Python
  npm run search -- Senior Backend
  npm run search -- React TypeScript
  npm run search -- Machine Learning AI

This will search through all scraped jobs in the database.
    `);
    process.exit(0);
  }

  const keywords = args;
  
  console.log('🔍 Searching Jobs Database\n');
  console.log(`Keywords: ${keywords.join(', ')}\n`);

  const db = new DatabaseManager('./careers.db');

  try {
    const jobs = db.searchJobs(keywords, 50);

    if (jobs.length === 0) {
      console.log('❌ No jobs found matching your keywords.');
      console.log('\nTips:');
      console.log('  - Try different or fewer keywords');
      console.log('  - Make sure you have scraped jobs first: npm run scrape-jobs');
      return;
    }

    console.log(`✓ Found ${jobs.length} matching jobs\n`);
    console.log('=' .repeat(80));

    // Get company info for each job
    const jobsWithCompany = jobs.map(job => {
      const company = db.getAllCompanies().find(c => c.id === job.company_id);
      return { ...job, company };
    });

    jobsWithCompany.forEach((job, index) => {
      console.log(`\n${index + 1}. ${job.title}`);
      console.log(`   Company: ${job.company?.name || 'Unknown'}`);
      if (job.location) console.log(`   Location: ${job.location}`);
      if (job.department) console.log(`   Department: ${job.department}`);
      if (job.job_url) console.log(`   Apply: ${job.job_url}`);
      if (job.company?.website) console.log(`   Website: ${job.company.website}`);
      console.log('   ' + '-'.repeat(78));
    });

    console.log('\n' + '='.repeat(80));
    console.log(`\nTotal: ${jobs.length} jobs found`);

    // Show statistics
    const totalJobs = db.getTotalJobCount();
    const companiesWithJobs = new Set(jobs.map(j => j.company_id)).size;
    
    console.log(`\n📊 Database Stats:`);
    console.log(`   Total jobs in database: ${totalJobs}`);
    console.log(`   Companies with matching jobs: ${companiesWithJobs}`);
    console.log(`   Match rate: ${((jobs.length / totalJobs) * 100).toFixed(1)}%`);

  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});
