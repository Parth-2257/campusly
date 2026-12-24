import { useQuery } from '@tanstack/react-query';
import { Award, Building2, TrendingUp, Users } from 'lucide-react';
import { fetchPlacementStats } from '../api';

export default function StatsTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['placements', 'stats'],
    queryFn: fetchPlacementStats,
  });

  if (isLoading || !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading placement statistics...
      </div>
    );
  }

  const maxOffers = Math.max(1, ...data.topRecruiters.map((r) => r.offers));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Offers</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">
                {data.totalOffers}
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {data.uniqueStudentsPlaced} of {data.totalStudents} active students placed
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Overall Placement
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">
                {data.overallPlacementPercentage}%
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Across {data.totalApplications} submitted applications
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Average Package
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">
                {data.averagePackageLpa > 0 ? `${data.averagePackageLpa} LPA` : '—'}
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Highest: {data.highestPackageLpa > 0 ? `${data.highestPackageLpa} LPA` : '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Partner Companies
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">
                {data.companiesCount}
              </p>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {data.openPostings} open postings right now
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Placement Percentage by Department
          </h3>
          <div className="mt-4 space-y-4">
            {data.departmentBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No department data yet.</p>
            ) : (
              data.departmentBreakdown.map((dept) => (
                <div key={dept.code} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {dept.code} —{' '}
                      <span className="text-slate-500 dark:text-slate-400">{dept.name}</span>
                    </span>
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {dept.placementPercentage}% ({dept.placedStudents}/{dept.totalStudents})
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                      style={{ width: `${Math.min(100, dept.placementPercentage)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">Top Recruiters</h3>
          <div className="mt-4 space-y-4">
            {data.topRecruiters.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No offers recorded yet. Offers appear here once applicants are marked Selected.
              </p>
            ) : (
              data.topRecruiters.map((rec) => (
                <div key={rec.companyId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {rec.name}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {rec.offers} {rec.offers === 1 ? 'offer' : 'offers'}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{
                        width: `${Math.max(8, Math.round((rec.offers / maxOffers) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
