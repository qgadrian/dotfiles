import { useState } from "react";
import {
  Action,
  ActionPanel,
  Form,
  Icon,
  Keyboard,
  List,
  showToast,
  Toast,
  useNavigation,
} from "@vicinae/api";
import {
  FavoritesSection,
  forgetFavorites,
  PagesList,
  type Page,
} from "./pages";
import { loadList, saveList } from "./store";

const ACCOUNTS_FILE = "github-accounts.json";

type AccountType = "user" | "org";
type Account = { login: string; type: AccountType };

const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const GH = "https://github.com";

// User settings pages always belong to whoever is logged in, so they fit your own accounts.
function userPages(login: string): Page[] {
  return [
    { section: "Account", title: "Profile", url: `${GH}/${login}` },
    {
      section: "Account",
      title: "Repositories",
      url: `${GH}/${login}?tab=repositories`,
    },
    { section: "Account", title: "Stars", url: `${GH}/${login}?tab=stars` },
    { section: "Account", title: "My Open Pull Requests", url: `${GH}/pulls` },
    { section: "Account", title: "Notifications", url: `${GH}/notifications` },
    { section: "Settings", title: "Settings", url: `${GH}/settings/profile` },
    {
      section: "Settings",
      title: "Password and Authentication",
      url: `${GH}/settings/security`,
    },
    {
      section: "Settings",
      title: "SSH and GPG Keys",
      url: `${GH}/settings/keys`,
    },
    { section: "Settings", title: "Billing", url: `${GH}/settings/billing` },
    {
      section: "Settings",
      title: "Installed GitHub Apps",
      url: `${GH}/settings/installations`,
    },
    {
      section: "Settings",
      title: "Authorized OAuth Apps",
      url: `${GH}/settings/applications`,
    },
    {
      section: "Developer Settings",
      title: "GitHub Apps",
      url: `${GH}/settings/apps`,
    },
    {
      section: "Developer Settings",
      title: "OAuth Apps",
      url: `${GH}/settings/developers`,
    },
    {
      section: "Developer Settings",
      title: "Fine-grained Personal Access Tokens",
      url: `${GH}/settings/personal-access-tokens`,
    },
    {
      section: "Developer Settings",
      title: "Personal Access Tokens (Classic)",
      url: `${GH}/settings/tokens`,
    },
  ];
}

function orgPages(login: string): Page[] {
  const settings = `${GH}/organizations/${login}/settings`;
  return [
    { section: "Organization", title: "Profile", url: `${GH}/${login}` },
    {
      section: "Organization",
      title: "Repositories",
      url: `${GH}/orgs/${login}/repositories`,
    },
    {
      section: "Organization",
      title: "Open Pull Requests",
      url: `${GH}/pulls?q=${encodeURIComponent(`is:open is:pr archived:false org:${login}`)}`,
    },
    {
      section: "Organization",
      title: "People",
      url: `${GH}/orgs/${login}/people`,
    },
    {
      section: "Organization",
      title: "Teams",
      url: `${GH}/orgs/${login}/teams`,
    },
    { section: "Settings", title: "Settings", url: `${settings}/profile` },
    {
      section: "Settings",
      title: "Member Privileges",
      url: `${settings}/member_privileges`,
    },
    {
      section: "Settings",
      title: "Actions Secrets",
      url: `${settings}/secrets/actions`,
    },
    { section: "Settings", title: "Billing", url: `${settings}/billing` },
    {
      section: "Settings",
      title: "Installed GitHub Apps",
      url: `${settings}/installations`,
    },
    {
      section: "Developer Settings",
      title: "GitHub Apps",
      url: `${settings}/apps`,
    },
    {
      section: "Developer Settings",
      title: "OAuth Apps",
      url: `${settings}/applications`,
    },
  ];
}

function pagesFor(account: Account) {
  return account.type === "org"
    ? orgPages(account.login)
    : userPages(account.login);
}

function parseLogin(input: string): string | null {
  const login = input
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "")
    .split("/")[0];
  return LOGIN_RE.test(login) ? login : null;
}

// Asks GitHub's public API whether a login is a user or an org (no auth; only the login is sent).
async function lookupAccount(login: string): Promise<Account> {
  const res = await fetch(
    `https://api.github.com/users/${encodeURIComponent(login)}`,
    {
      headers: { Accept: "application/vnd.github+json" },
    },
  );
  if (res.status === 404)
    throw new Error(`No GitHub user or organization named ${login}`);
  if (!res.ok) throw new Error(`GitHub API answered ${res.status}`);
  const data = (await res.json()) as { login: string; type: string };
  return {
    login: data.login,
    type: data.type === "Organization" ? "org" : "user",
  };
}

function isAccount(value: unknown): value is Account {
  const a = value as Account;
  return (
    typeof a?.login === "string" && (a.type === "user" || a.type === "org")
  );
}

function AddAccountForm({
  onAdd,
  initial,
}: {
  onAdd: (login: string, type?: AccountType) => Promise<boolean>;
  initial?: string;
}) {
  const { pop } = useNavigation();
  const [error, setError] = useState<string | undefined>();

  return (
    <Form
      navigationTitle="Add GitHub Account"
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title="Add Account"
            icon={Icon.Plus}
            onSubmit={async (values) => {
              const login = parseLogin(String(values.login ?? ""));
              if (!login) {
                setError("Use a GitHub username, organization or its URL");
                return false;
              }
              const type =
                values.type === "auto"
                  ? undefined
                  : (values.type as AccountType);
              if (await onAdd(login, type)) pop();
            }}
          />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="login"
        title="Account"
        placeholder="username, organization or https://github.com/name"
        defaultValue={initial}
        error={error}
        onChange={() => setError(undefined)}
      />
      <Form.Dropdown id="type" title="Type" defaultValue="auto">
        <Form.Dropdown.Item title="Detect automatically" value="auto" />
        <Form.Dropdown.Item title="User" value="user" />
        <Form.Dropdown.Item title="Organization" value="org" />
      </Form.Dropdown>
    </Form>
  );
}

export default function Command() {
  const [accounts, setAccounts] = useState<Account[]>(() => {
    try {
      return loadList(ACCOUNTS_FILE, isAccount);
    } catch (e) {
      showToast({
        style: Toast.Style.Failure,
        title: "Could not read account list",
        message: String(e),
      });
      return [];
    }
  });
  const [searchText, setSearchText] = useState("");

  const isSaved = (login: string) =>
    accounts.some((a) => a.login.toLowerCase() === login.toLowerCase());

  const update = (next: Account[]) => {
    saveList(ACCOUNTS_FILE, next);
    setAccounts(next);
  };

  const add = async (login: string, type?: AccountType): Promise<boolean> => {
    if (isSaved(login)) {
      showToast({
        style: Toast.Style.Failure,
        title: `${login} is already saved`,
      });
      return false;
    }
    try {
      const account = type ? { login, type } : await lookupAccount(login);
      update(
        [...accounts, account].sort((a, b) => a.login.localeCompare(b.login)),
      );
      showToast({
        style: Toast.Style.Success,
        title: `Added ${account.login} (${account.type === "org" ? "organization" : "user"})`,
      });
      return true;
    } catch (e) {
      showToast({
        style: Toast.Style.Failure,
        title: "Could not add account",
        message: `${e instanceof Error ? e.message : String(e)}. Use Add Account… to pick the type.`,
      });
      return false;
    }
  };

  const remove = (login: string) => {
    update(accounts.filter((a) => a.login !== login));
    forgetFavorites(login);
    showToast({ style: Toast.Style.Success, title: `Removed ${login}` });
  };

  const typed = parseLogin(searchText);
  const canQuickAdd = typed !== null && !isSaved(typed);

  const addAction = (
    <Action.Push
      title="Add Account…"
      icon={Icon.Plus}
      shortcut={Keyboard.Shortcut.Common.New}
      target={<AddAccountForm onAdd={add} initial={typed ?? undefined} />}
    />
  );

  return (
    <List
      filtering
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Search accounts, or type a username or organization to add it"
    >
      <List.EmptyView
        title="No saved accounts"
        description="Type a GitHub username or organization to add it."
        actions={<ActionPanel>{addAction}</ActionPanel>}
      />
      <FavoritesSection
        targets={accounts.map((a) => a.login)}
        pagesFor={(login) => {
          const account = accounts.find((a) => a.login === login);
          return account ? pagesFor(account) : [];
        }}
      />
      <List.Section title="Accounts">
        {accounts.map((account) => (
          <List.Item
            key={account.login}
            title={account.login}
            subtitle={account.type === "org" ? "Organization" : "User"}
            icon="github.png"
            keywords={pagesFor(account).map((p) => p.title)}
            actions={
              <ActionPanel>
                <Action.Push
                  title="Show Pages"
                  icon={Icon.BulletPoints}
                  target={
                    <PagesList
                      target={account.login}
                      pages={pagesFor(account)}
                    />
                  }
                />
                <Action.OpenInBrowser
                  title="Open Profile"
                  url={`${GH}/${account.login}`}
                  shortcut={Keyboard.Shortcut.Common.Open}
                />
                <Action.OpenInBrowser
                  title="Open Settings"
                  url={
                    account.type === "org"
                      ? `${GH}/organizations/${account.login}/settings/profile`
                      : `${GH}/settings/profile`
                  }
                  shortcut={{ modifiers: ["cmd"], key: "," }}
                />
                {addAction}
                <Action
                  title="Remove Account"
                  icon={Icon.Trash}
                  style={Action.Style.Destructive}
                  shortcut={Keyboard.Shortcut.Common.Remove}
                  onAction={() => remove(account.login)}
                />
              </ActionPanel>
            }
          />
        ))}
      </List.Section>
      {canQuickAdd && (
        <List.Section title="Add">
          <List.Item
            title={`Add ${typed}`}
            subtitle="Detects user or organization"
            icon={Icon.Plus}
            keywords={[searchText, typed!]}
            actions={
              <ActionPanel>
                <Action
                  title={`Add ${typed}`}
                  icon={Icon.Plus}
                  onAction={async () => {
                    if (await add(typed!)) setSearchText("");
                  }}
                />
                {addAction}
              </ActionPanel>
            }
          />
        </List.Section>
      )}
    </List>
  );
}
