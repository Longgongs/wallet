import { useId, useRef } from 'react'
import { Dialog } from './Dialog.tsx'
import { Icon } from './Icon.tsx'

export type NewItem = 'expense' | 'income' | 'cardTransaction'

const ITEMS: [NewItem, string, string][] = [
  ['expense', 'รายจ่าย', 'รวมเงินเก็บและค่างวด'],
  ['income', 'รายได้', 'รวมเงินที่ดึงจากบัญชีเก็บเงิน'],
  ['cardTransaction', 'รายการใช้บัตร', 'สิ่งที่จ่ายด้วยบัตรเครดิต'],
]

/** What the add button of a phone offers, on every screen. */
export function AddMenu({ onChoose, onClosed }: { onChoose: (item: NewItem) => void; onClosed: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  return (
    <Dialog ref={dialog} titleId={titleId} onClosed={onClosed}>
      <h2 id={titleId}>เพิ่มรายการ</h2>
      <ul className="add-menu">
        {ITEMS.map(([item, label, hint]) => (
          <li key={item}>
            <button type="button" className={item} onClick={() => onChoose(item)}>
              <span>
                {label}
                <span className="details">{hint}</span>
              </span>
              <Icon name="next" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="button plain" onClick={() => dialog.current?.close()}>
        ยกเลิก
      </button>
    </Dialog>
  )
}
