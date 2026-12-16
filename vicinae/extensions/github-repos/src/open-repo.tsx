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
  renameRepoFavorites,
  type Page,
} from "./pages";
import { loadList, saveList } from "./store";

const REPOS_FILE = "github-repos.json";

const REPO_RE = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

function prsUrl(repo: string) {
  return `https://github.com/${repo}/pulls?q=sort%3Aupdated-desc+is%3Apr+state%3Aopen+`;
}

function repoPages(repo: string): Page[] {
  const r = `https://github.com/${repo}`;
  return [
    { section: "Repository", title: "Open Pull Requests", url: prsUrl(repo) },
    { section: "Repository", title: "Code", url: r },
    { section: "Repository", title: "Issues", url: `${r}/issues` },
    { section: "Repository", title: "Actions", url: `${r}/actions` },
    { section: "Repository", title: "Releases", url: `${r}/releases` },
    { section: "Repository", title: "Branches", url: `${r}/branches` },
    { section: "Repository", title: "Commits", url: `${r}/commits` },
    { section: "Repository", title: "Security", url: `${r}/security` },
    { section: "Repository", title: "Insights", url: `${r}/pulse` },
    { section: "Settings", title: "Settings", url: `${r}/settings` },
    {
      section: "Settings",
      title: "Collaborators and Teams",
      url: `${r}/settings/access`,
    },
    {
      section: "Settings",
      title: "Rules and Branch Protection",
      url: `${r}/settings/rules`,
    },
    {
      section: "Settings",
      title: "Actions Secrets",
      url: `${r}/settings/secrets/actions`,
    },
    {
      section: "Settings",
      title: "Actions Variables",
      url: `${r}/settings/variables/actions`,
    },
    {
      section: "Settings",
      title: "Environments",
      url: `${r}/settings/environments`,
    },
    { section: "Settings", title: "Webhooks", url: `${r}/settings/hooks` },
    { section: "Settings", title: "Deploy Keys", url: `${r}/settings/keys` },
    { section: "Settings", title: "Pages", url: `${r}/settings/pages` },
  ];
}

// Accepts "owner/repo", "github.com/owner/repo" or a full GitHub URL; returns "owner/repo" or null.
function parseRepo(input: string): string | null {
  const s = input
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "")
    .replace(/\.git$/, "");
  const repo = s.split("/").slice(0, 2).join("/");
  return REPO_RE.test(repo) ? repo : null;
}

function loadRepos(): string[] {
  return loadList(REPOS_FILE, (r): r is string => typeof r === "string");
}

function saveRepos(repos: string[]) {
  saveList(REPOS_FILE, repos);
}

function RepoForm({
  onSave,
  initial,
  editing = false,
}: {
  onSave: (repo: string) => boolean;
  initial?: string;
  editing?: boolean;
}) {
  const { pop } = useNavigation();
  const [error, setError] = useState<string | undefined>();

  return (
    <Form
      navigationTitle={editing ? "Edit GitHub Repo" : "Add GitHub Repo"}
      actions={
        <ActionPanel>
          <Action.SubmitForm
            title={editing ? "Save Changes" : "Add Repo"}
            icon={editing ? Icon.Pencil : Icon.Plus}
            onSubmit={(values) => {
              const repo = parseRepo(String(values.repo ?? ""));
              if (!repo) {
                setError("Use owner/repo or a GitHub URL");
                return false;
              }
              if (!onSave(repo)) return false;
              pop();
            }}
          />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="repo"
        title="Repo"
        placeholder="owner/repo or https://github.com/owner/repo"
        defaultValue={initial}
        error={error}
        onChange={() => setError(undefined)}
      />
    </Form>
  );
}

export default function Command() {
  const [repos, setRepos] = useState<string[]>(() => {
    try {
      return loadRepos();
    } catch (e) {
      showToast({
        style: Toast.Style.Failure,
        title: "Could not read repo list",
        message: String(e),
      });
      return [];
    }
  });
  const [searchText, setSearchText] = useState("");

  const update = (next: string[]) => {
    saveRepos(next);
    setRepos(next);
  };

  const save = (repo: string, previous?: string): boolean => {
    if (repo === previous) return true;
    if (
      repos.some((r) => r !== previous && r.toLowerCase() === repo.toLowerCase())
    ) {
      showToast({
        style: Toast.Style.Failure,
        title: `${repo} is already saved`,
      });
      return false;
    }
    const next = previous
      ? repos.map((r) => (r === previous ? repo : r))
      : [...repos, repo];
    try {
      next.sort((a, b) => a.localeCompare(b));
      saveRepos(next);
      if (previous) {
        try {
          renameRepoFavorites(previous, repo);
        } catch (e) {
          saveRepos(repos);
          throw e;
        }
      }
      setRepos(next);
    } catch (e) {
      showToast({
        style: Toast.Style.Failure,
        title: "Could not save repo",
        message: String(e),
      });
      return false;
    }
    if (previous) setSearchText("");
    showToast({
      style: Toast.Style.Success,
      title: previous ? `Updated ${repo}` : `Added ${repo}`,
    });
    return true;
  };

  const remove = (repo: string) => {
    update(repos.filter((r) => r !== repo));
    forgetFavorites(repo);
    showToast({ style: Toast.Style.Success, title: `Removed ${repo}` });
  };

  // Typing or pasting a repo that is not saved yet offers to add it right away.
  const typed = parseRepo(searchText);
  const canQuickAdd =
    typed !== null &&
    !repos.some((r) => r.toLowerCase() === typed.toLowerCase());

  const addAction = (
    <Action.Push
      title="Add Repo…"
      icon={Icon.Plus}
      shortcut={Keyboard.Shortcut.Common.New}
      target={<RepoForm onSave={save} initial={typed ?? undefined} />}
    />
  );

  return (
    <List
      filtering
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="Search repos, or type owner/repo to add one"
    >
      {canQuickAdd && (
        <List.Item
          title={`Add ${typed}`}
          icon={Icon.Plus}
          keywords={[searchText, typed!]}
          actions={
            <ActionPanel>
              <Action
                title={`Add ${typed}`}
                icon={Icon.Plus}
                onAction={() => {
                  if (save(typed!)) setSearchText("");
                }}
              />
            </ActionPanel>
          }
        />
      )}
      <List.EmptyView
        title="No saved repos"
        description="Type owner/repo or paste a GitHub URL to add one."
        actions={<ActionPanel>{addAction}</ActionPanel>}
      />
      <FavoritesSection targets={repos} pagesFor={repoPages} />
      <List.Section title="Repos">
        {repos.map((repo) => (
          <List.Item
            key={repo}
            title={repo}
            icon="github.png"
            actions={
              <ActionPanel>
                <Action.OpenInBrowser
                  title="Open Pull Requests"
                  url={prsUrl(repo)}
                />
                <Action.Push
                  title="Show Pages"
                  icon={Icon.BulletPoints}
                  shortcut={{ modifiers: ["cmd"], key: "return" }}
                  target={<PagesList target={repo} pages={repoPages(repo)} />}
                />
                <Action.OpenInBrowser
                  title="Open Repo"
                  url={`https://github.com/${repo}`}
                  shortcut={Keyboard.Shortcut.Common.Open}
                />
                <Action.CopyToClipboard
                  title="Copy owner/repo"
                  content={repo}
                />
                {addAction}
                <Action.Push
                  title="Edit Repo…"
                  icon={Icon.Pencil}
                  target={
                    <RepoForm
                      editing
                      initial={repo}
                      onSave={(next) => save(next, repo)}
                    />
                  }
                />
                <Action
                  title="Remove Repo"
                  icon={Icon.Trash}
                  style={Action.Style.Destructive}
                  shortcut={Keyboard.Shortcut.Common.Remove}
                  onAction={() => remove(repo)}
                />
              </ActionPanel>
            }
          />
        ))}
      </List.Section>
    </List>
  );
}
