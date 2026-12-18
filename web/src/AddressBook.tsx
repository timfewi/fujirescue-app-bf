import { useEffect, useRef, useState } from "react";
import { BookUser, Check, PenLine, Trash2, X } from "lucide-react";
import { contacts, saveContacts } from "./recipients";

export function AddressBook({
  account,
  select,
  disabled,
}: {
  account: string;
  select: (address: string) => void;
  disabled?: boolean;
}) {
  const [list, setList] = useState(() => contacts(account));
  const [editing, setEditing] = useState<string>();
  const [filter, setFilter] = useState("");
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const refresh = () => setList(contacts(account));
    window.addEventListener("recipientsChanged", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("recipientsChanged", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [account]);
  if (!list.length) return null;
  const matches = list.filter((c) =>
    (c.name + " " + c.address).toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <details
      className="address-book"
      ref={panel}
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          setEditing(undefined);
          setFilter("");
        }
      }}
    >
      <summary>
        <BookUser size={16} /> Address book · {list.length}
      </summary>
      <p>Confirmed Fuji recipients for this account on this device.</p>
      {list.length > 3 && (
        <input
          type="search"
          aria-label="Search recipients"
          placeholder="Name or address"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      {!matches.length && <p>No matching recipients</p>}
      <div className="contacts">
        {matches.map(({ address, name }) =>
          editing === address ? (
            <form
              key={address}
              onSubmit={(e) => {
                e.preventDefault();
                const label = String(new FormData(e.currentTarget).get("label")).trim();
                saveContacts(
                  account,
                  contacts(account).map((c) => (c.address === address ? { ...c, name: label } : c)),
                );
                setEditing(undefined);
                setFilter("");
              }}
            >
              <input
                autoFocus
                aria-label="Recipient name"
                placeholder="Recipient name"
                name="label"
                maxLength={48}
                defaultValue={name}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setEditing(undefined);
                  }
                }}
              />
              <button type="submit" className="icon-btn" aria-label="Save name">
                <Check size={16} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Cancel"
                onClick={() => setEditing(undefined)}
              >
                <X size={16} />
              </button>
            </form>
          ) : (
            <div key={address}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  select(address);
                  if (panel.current) panel.current.open = false;
                }}
              >
                {name && <bdi>{name}</bdi>}
                <code>{address}</code>
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Edit name"
                aria-label={"Edit name for " + address}
                onClick={() => setEditing(address)}
              >
                <PenLine size={15} />
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Remove from address book"
                aria-label={"Remove recipient " + address}
                onClick={() => {
                  saveContacts(
                    account,
                    contacts(account).filter((c) => c.address !== address),
                  );
                  setFilter("");
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ),
        )}
      </div>
    </details>
  );
}
