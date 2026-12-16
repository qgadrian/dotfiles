import { useSyncExternalStore } from "react";
import {
  Action,
  ActionPanel,
  Icon,
  Keyboard,
  List,
  showToast,
  Toast,
} from "@vicinae/api";
import { loadList, saveList } from "./store";

// A GitHub page of a saved target: an account ("qgadrian") or a repo ("owner/repo").
export type Page = { title: string; url: string; section: string };

// Favorite pages, shared by every command. Kept in a module-level store so a list and the
// page list pushed on top of it stay in sync when either one toggles a favorite.
type Favorite = { target: string; url: string };
const FAVORITES_FILE = "github-favorites.json";

function isFavorite(value: unknown): value is Favorite {
  const f = value as Favorite;
  return typeof f?.target === "string" && typeof f?.url === "string";
}

let favorites: Favorite[] = [];
try {
  favorites = loadList(FAVORITES_FILE, isFavorite);
} catch {
  favorites = [];
}
const listeners = new Set<() => void>();

function setFavorites(next: Favorite[]) {
  saveList(FAVORITES_FILE, next);
  favorites = next;
  listeners.forEach((listener) => listener());
}

/** Drops the favorites of a target that is no longer saved. */
export function forgetFavorites(target: string) {
  if (favorites.some((f) => f.target === target))
    setFavorites(favorites.filter((f) => f.target !== target));
}

export function renameRepoFavorites(previous: string, repo: string) {
  if (!favorites.some((f) => f.target === previous)) return;
  const oldUrl = `https://github.com/${previous}`;
  const newUrl = `https://github.com/${repo}`;
  setFavorites(
    favorites.map((f) =>
      f.target === previous
        ? { target: repo, url: newUrl + f.url.slice(oldUrl.length) }
        : f,
    ),
  );
}

export function useFavorites() {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => favorites,
  );
  const has = (target: string, url: string) =>
    current.some((f) => f.target === target && f.url === url);
  const toggle = (target: string, page: Page) => {
    const on = has(target, page.url);
    setFavorites(
      on
        ? current.filter((f) => !(f.target === target && f.url === page.url))
        : [...current, { target, url: page.url }],
    );
    showToast({
      style: Toast.Style.Success,
      title: on
        ? `Removed ${page.title} from favorites`
        : `Added ${page.title} to favorites`,
    });
  };
  return { favorites: current, has, toggle };
}

function PageActions({ target, page }: { target: string; page: Page }) {
  const { has, toggle } = useFavorites();
  const on = has(target, page.url);
  return (
    <ActionPanel>
      <Action.OpenInBrowser title="Open in Browser" url={page.url} />
      <Action
        title={on ? "Remove from Favorites" : "Add to Favorites"}
        icon={on ? Icon.StarDisabled : Icon.Star}
        shortcut={Keyboard.Shortcut.Common.Pin}
        onAction={() => toggle(target, page)}
      />
      <Action.CopyToClipboard title="Copy URL" content={page.url} />
    </ActionPanel>
  );
}

/** Searchable list of a target's pages, with its favorites on top. */
export function PagesList({
  target,
  pages,
}: {
  target: string;
  pages: Page[];
}) {
  const { has } = useFavorites();
  const starred = pages.filter((p) => has(target, p.url));
  const rest = pages.filter((p) => !has(target, p.url));
  const sections = [...new Set(rest.map((p) => p.section))];
  const item = (page: Page, star = false) => (
    <List.Item
      key={page.url}
      title={page.title}
      icon={star ? Icon.Star : Icon.Globe}
      actions={<PageActions target={target} page={page} />}
    />
  );
  return (
    <List
      navigationTitle={target}
      searchBarPlaceholder={`Search ${target} pages`}
    >
      {starred.length > 0 && (
        <List.Section title="Favorites">
          {starred.map((p) => item(p, true))}
        </List.Section>
      )}
      {sections.map((section) => (
        <List.Section key={section} title={section}>
          {rest.filter((p) => p.section === section).map((p) => item(p))}
        </List.Section>
      ))}
    </List>
  );
}

/** Favorites of the given targets, for the top of a command's main list. */
export function FavoritesSection({
  targets,
  pagesFor,
}: {
  targets: string[];
  pagesFor: (target: string) => Page[];
}) {
  const { favorites: current } = useFavorites();
  const items = current.flatMap((f) => {
    if (!targets.includes(f.target)) return [];
    const page = pagesFor(f.target).find((p) => p.url === f.url);
    return page ? [{ target: f.target, page }] : [];
  });
  if (items.length === 0) return null;
  return (
    <List.Section title="Favorites">
      {items.map(({ target, page }) => (
        <List.Item
          key={`${target} ${page.url}`}
          title={page.title}
          subtitle={target}
          icon={Icon.Star}
          actions={<PageActions target={target} page={page} />}
        />
      ))}
    </List.Section>
  );
}
