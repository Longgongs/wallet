// The nine summary lines, each shown once: what is left comes first.
import { summarizeMonth } from '../../domain/budget.ts'
import type { Summary } from '../../domain/budget.ts'
import type { Budget, MonthKey } from '../../domain/types.ts'
import { amountText } from './format.ts'
import { screenHref } from './screen.ts'
import type { Screen } from './screen.ts'

interface Group {
  title: string
  lines: { line: keyof Summary; label: string; screen?: Screen }[]
}

const GROUPS: Group[] = [
  {
    title: 'ยังต้องจ่าย',
    lines: [
      { line: 'unpaidExpense', label: 'รายจ่ายที่ยังไม่จ่าย', screen: 'entries' },
      { line: 'cardOutstanding', label: 'ยอดค้างชำระบัตร', screen: 'cards' },
    ],
  },
  {
    title: 'ที่มาของคงเหลือ',
    lines: [
      { line: 'income', label: 'รายได้' },
      { line: 'generalExpense', label: 'รายจ่ายทั่วไป' },
      { line: 'cardSpending', label: 'ใช้จ่ายบัตรเครดิต' },
      { line: 'toSavings', label: 'เงินเข้าบัญชีเก็บเงิน' },
    ],
  },
  {
    title: 'เงินเก็บ',
    lines: [
      { line: 'fromSavings', label: 'ดึงจากบัญชีเก็บเงิน' },
      { line: 'savingsBalance', label: 'เงินเก็บคงเหลือ', screen: 'savings' },
    ],
  },
]

export function Overview({ budget, month }: { budget: Budget; month: MonthKey }) {
  const { byMember, total } = summarizeMonth(budget, month)
  const columns = [...budget.members.map((m) => byMember[m.id]), total]
  const remaining = (summary: Summary) => (
    <dd className={summary.remaining < 0 ? 'negative' : undefined}>{amountText(summary.remaining)}</dd>
  )

  return (
    <>
      <section className="remaining" aria-labelledby="remaining-title">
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

      <section aria-label="สรุป">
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
          {GROUPS.map((group) => (
            <tbody key={group.title}>
              <tr className="group">
                <th scope="rowgroup" colSpan={columns.length + 1}>
                  {group.title}
                </th>
              </tr>
              {group.lines.map(({ line, label, screen }) => (
                <tr key={line}>
                  <th scope="row">{screen ? <a href={screenHref(screen)}>{label}</a> : label}</th>
                  {columns.map((summary, i) => (
                    <td key={i}>{amountText(summary[line])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>
    </>
  )
}
