import type { Job } from './types.ts';

export const JOBS: Record<string, Job> = {
  janitor: {
    id: 'janitor',
    nameKey: 'jobs.janitor.name',
    summaryKey: 'jobs.janitor.summary',
    initialStatement: {
      income: { salary: 1600, passiveIncome: 0 },
      expenses: {
        taxes: 280,
        homeMortgagePayment: 200,
        schoolLoanPayment: 0,
        carLoanPayment: 60,
        creditCardPayment: 60,
        otherExpenses: 300,
        childExpenses: 0,
      },
      assets: { cash: 560, holdings: [] },
      liabilities: {
        homeMortgage: 20000,
        schoolLoans: 0,
        carLoans: 4000,
        creditCards: 2000,
        bankLoan: 0,
      },
      childrenCount: 0,
    },
  },
  teacher: {
    id: 'teacher',
    nameKey: 'jobs.teacher.name',
    summaryKey: 'jobs.teacher.summary',
    initialStatement: {
      income: { salary: 3300, passiveIncome: 0 },
      expenses: {
        taxes: 630,
        homeMortgagePayment: 500,
        schoolLoanPayment: 60,
        carLoanPayment: 100,
        creditCardPayment: 90,
        otherExpenses: 810,
        childExpenses: 0,
      },
      assets: { cash: 1200, holdings: [] },
      liabilities: {
        homeMortgage: 50000,
        schoolLoans: 12000,
        carLoans: 5000,
        creditCards: 3000,
        bankLoan: 0,
      },
      childrenCount: 0,
    },
  },
  engineer: {
    id: 'engineer',
    nameKey: 'jobs.engineer.name',
    summaryKey: 'jobs.engineer.summary',
    initialStatement: {
      income: { salary: 4900, passiveIncome: 0 },
      expenses: {
        taxes: 1050,
        homeMortgagePayment: 700,
        schoolLoanPayment: 60,
        carLoanPayment: 140,
        creditCardPayment: 120,
        otherExpenses: 1140,
        childExpenses: 0,
      },
      assets: { cash: 1800, holdings: [] },
      liabilities: {
        homeMortgage: 75000,
        schoolLoans: 12000,
        carLoans: 7000,
        creditCards: 4000,
        bankLoan: 0,
      },
      childrenCount: 0,
    },
  },
  doctor: {
    id: 'doctor',
    nameKey: 'jobs.doctor.name',
    summaryKey: 'jobs.doctor.summary',
    initialStatement: {
      income: { salary: 13200, passiveIncome: 0 },
      expenses: {
        taxes: 3420,
        homeMortgagePayment: 1900,
        schoolLoanPayment: 750,
        carLoanPayment: 380,
        creditCardPayment: 270,
        otherExpenses: 2880,
        childExpenses: 0,
      },
      assets: { cash: 3500, holdings: [] },
      liabilities: {
        homeMortgage: 202000,
        schoolLoans: 150000,
        carLoans: 19000,
        creditCards: 9000,
        bankLoan: 0,
      },
      childrenCount: 0,
    },
  },
};

export const JOB_LIST: readonly Job[] = Object.values(JOBS);
