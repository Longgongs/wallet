// The nine summary lines: what is left comes first, then where the income went.
import { useId } from 'react'
import { incomeBreakdown } from '../../domain/breakdown.ts'
import type { IncomePart } from '../../domain/breakdown.ts'
import { summarizeMonth } from '../../domain/budget.ts'
import type { Summary } from '../../domain/budget.ts'
import { formatSatang } from '../../domain/money.ts'
import type { Budget, MonthKey } from '../../domain/types.ts'
import { screenHref } from './screen.ts'
import type { Screen } from './screen.ts'

interface Group {
  title: string
  className: string
  lines: { line: keyof Summary; label: string; screen?: Screen }[]
}

const GROUPS: Group[] = [
  {
    title: 'ยังต้องจ่าย',
    className: 'to-pay',
    lines: [
      { line: 'unpaidExpense', label: 'รายจ่ายที่ยังไม่จ่าย', screen: 'entries' },
      { line: 'cardOutstanding', label: 'ยอดค้างชำระบัตร', screen: 'cards' },
    ],
  },
  {
    title: 'ที่มาของคงเหลือ',
    className: 'sources',
    lines: [
      { line: 'income', label: 'รายได้' },
      { line: 'generalExpense', label: 'รายจ่ายทั่วไป' },
      { line: 'cardSpending', label: 'ใช้จ่ายบัตรเครดิต' },
      { line: 'toSavings', label: 'เงินเข้าบัญชีเก็บเงิน' },
    ],
  },
  {
    title: 'เงินเก็บ',
    className: 'savings',
    lines: [
      { line: 'fromSavings', label: 'ดึงจากบัญชีเก็บเงิน' },
      { line: 'savingsBalance', label: 'เงินเก็บคงเหลือ', screen: 'savings' },
    ],
  },
]

const PART_LABELS: Record<IncomePart['line'], string> = {
  generalExpense: 'ทั่วไป',
  cardSpending: 'บัตร',
  toSavings: 'เก็บเงิน',
  remaining: 'เหลือ',
}

export function Overview({ budget, month }: { budget: Budget; month: MonthKey }) {
  const { byMember, total } = summarizeMonth(budget, month)
  const remaining = (summary: Summary) => (
    <dd className={summary.remaining < 0 ? 'negative' : undefined}>{formatSatang(summary.remaining)}</dd>
  )

  return (
    <div className="overview">
      <section className="balance" aria-labelledby="remaining-title">
        <h2 id="remaining-title">คงเหลือ</h2>
        <dl>
          <div className="total">
            <dt>รวม</dt>
            {remaining(total)}
          </div>
          {budget.members.map((m) => (
            <div key={m.id}>
              <dt>{m.name}</dt>
              {remaining(byMember[m.id])}
            </div>
          ))}
        </dl>
      </section>

      <Breakdown total={total} />
      {GROUPS.map((group) => (
        <GroupTable key={group.title} group={group} budget={budget} byMember={byMember} total={total} />
      ))}
    </div>
  )
}

function Breakdown({ total }: { total: Summary }) {
  const parts = incomeBreakdown(total)
  return (
    <section className="breakdown" aria-labelledby="breakdown-title">
      <h2 id="breakdown-title">
        รายได้ไปไหนบ้าง <span>{formatSatang(total.income)}</span>
      </h2>
      {/* The list below says the same in words. */}
      <div className="bar" aria-hidden="true">
        {parts
          .filter((part) => part.share > 0)
          .map((part) => (
            <span key={part.line} className={part.line} style={{ flexGrow: part.share }} />
          ))}
      </div>
      <ul>
        {parts.map((part) => (
          <li key={part.line} className={part.line}>
            {part.line === 'remaining' && part.amount < 0 ? 'ใช้เกิน' : PART_LABELS[part.line]}{' '}
            {formatSatang(part.line === 'remaining' ? Math.abs(part.amount) : part.amount)}
          </li>
        ))}
      </ul>
    </section>
  )
}

interface GroupTableProps {
  group: Group
  budget: Budget
  byMember: Record<string, Summary>
  total: Summary
}

function GroupTable({ group, budget, byMember, total }: GroupTableProps) {
  const id = useId()
  const columns = [...budget.members.map((m) => byMember[m.id]), total]
  return (
    <section className={group.className} aria-labelledby={id}>
      <h2 id={id}>{group.title}</h2>
      <table className="summary">
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">บรรทัด</span>
            </th>
            {budget.members.map((m) => (
              <th key={m.id} scope="col">
                {m.name}
              </th>
            ))}
            <th scope="col">รวม</th>
          </tr>
        </thead>
        <tbody>
          {group.lines.map(({ line, label, screen }) => (
            <tr key={line}>
              <th scope="row">{screen ? <a href={screenHref(screen)}>{label}</a> : label}</th>
              {columns.map((summary, i) => (
                <td key={i}>{formatSatang(summary[line])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
