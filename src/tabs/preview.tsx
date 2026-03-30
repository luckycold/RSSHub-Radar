import { useEffect, useState } from "react"

import "~/lib/style.css"

import xss from "xss"

import RSSHubIcon from "~/assets/icon.png"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/lib/components/Card"
import { useDark } from "~/lib/hooks/use-dark"
import RSSItem from "~/popup/RSSItem"

type PreviewItem = {
  link?: string
  title?: string
  pubDate?: string
  content?: string
  "content:encoded"?: string
}

type PreviewFeed = {
  title?: string
  description?: string
  link?: string
  image?: {
    url?: string
  }
  items?: PreviewItem[]
}

function getElementName(element: Element) {
  return (element.localName || element.tagName).toLowerCase()
}

function getChildElements(node: Node) {
  return Array.from(node.childNodes).filter(
    (child): child is Element => child.nodeType === Node.ELEMENT_NODE,
  )
}

function getChildrenByName(node: Node, names: string[]) {
  return getChildElements(node).filter((child) =>
    names.includes(getElementName(child)),
  )
}

function getChildByName(node: Node, names: string[]) {
  return getChildrenByName(node, names)[0]
}

function getText(node?: Element) {
  return node?.textContent?.trim() || undefined
}

function getLink(node: Node) {
  const links = getChildrenByName(node, ["link"])
  const link =
    links.find((item) => !item.getAttribute("rel")) ||
    links.find((item) => item.getAttribute("rel") === "alternate") ||
    links[0]

  return link?.getAttribute("href")?.trim() || getText(link)
}

function parseRSSItem(item: Element): PreviewItem {
  return {
    title: getText(getChildByName(item, ["title"])),
    link: getLink(item),
    pubDate:
      getText(getChildByName(item, ["pubdate"])) ||
      getText(getChildByName(item, ["published", "updated"])),
    content: getText(
      getChildByName(item, ["description", "summary", "content"]),
    ),
    "content:encoded": getText(getChildByName(item, ["encoded"])),
  }
}

function parseFeedContent(content: string): PreviewFeed {
  const document = new DOMParser().parseFromString(content, "text/xml")
  if (document.querySelector("parsererror")) {
    throw new Error("Unable to parse feed XML")
  }

  const root = document.documentElement
  const rootName = getElementName(root)

  if (rootName === "rss" || rootName === "rdf") {
    const channel = getChildByName(root, ["channel"])
    if (!channel) {
      throw new Error("Invalid RSS feed")
    }

    return {
      title: getText(getChildByName(channel, ["title"])),
      description: getText(getChildByName(channel, ["description"])),
      link: getLink(channel),
      image: {
        url: getText(
          getChildByName(getChildByName(channel, ["image"]), ["url"]),
        ),
      },
      items: getChildrenByName(channel, ["item"]).map(parseRSSItem),
    }
  }

  if (rootName === "feed") {
    return {
      title: getText(getChildByName(root, ["title"])),
      description:
        getText(getChildByName(root, ["subtitle", "tagline"])) ||
        getText(getChildByName(root, ["description"])),
      link: getLink(root),
      image: {
        url:
          getText(getChildByName(root, ["logo", "icon"])) ||
          getText(getChildByName(getChildByName(root, ["image"]), ["url"])),
      },
      items: getChildrenByName(root, ["entry"]).map(parseRSSItem),
    }
  }

  throw new Error("Unsupported feed format")
}

function PreviewPage() {
  useDark()

  const url = new URLSearchParams(window.location.search).get("url")

  const [parsed, setParsed] = useState<PreviewFeed>()
  const [error, setError] = useState<Error>()

  useEffect(() => {
    const run = async () => {
      try {
        if (!url) {
          throw new Error("Missing preview URL")
        }

        const response = await fetch(url)
        if (!response.ok) {
          throw new Error(`Failed to fetch feed: ${response.status}`)
        }

        const content = await response.text()
        setParsed(parseFeedContent(content))
      } catch (error) {
        setError(error instanceof Error ? error : new Error(String(error)))
      }
    }
    run()
  }, [url])

  return (
    <div className="max-w-screen-lg mx-auto py-16 text-base space-y-8">
      <div className="flex">
        {parsed?.image?.url && (
          <div className="w-24 h-24 overflow-hidden rounded-xl mr-8 object-cover">
            <img
              className="object-cover"
              src={parsed?.image?.url || RSSHubIcon}
            />
          </div>
        )}
        <div className="space-y-2 flex-1">
          <h1 className="text-3xl font-bold text-primary">{parsed?.title}</h1>
          <div className="text-zinc-600">{parsed?.description}</div>
          <div className="text-zinc-600">
            <a className="underline" href={parsed?.link}>
              {parsed?.link}
            </a>
          </div>
        </div>
      </div>
      <div className="w-fit flex items-center justify-center">
        <RSSItem
          item={{
            title: "",
            url,
            image: RSSHubIcon,
          }}
          type="currentPageRSS"
          hidePreview={true}
        />
      </div>
      <div className="space-y-8">
        {parsed?.items?.map((item, index) => (
          <Card key={index}>
            <CardHeader>
              <CardTitle>
                <a href={item.link}>{item.title}</a>
              </CardTitle>
              <CardDescription>{item.pubDate}</CardDescription>
            </CardHeader>
            <CardContent>
              <div
                className="text-zinc-600 text-sm max-h-96 overflow-y-auto [&_img]:max-h-60 [&_img]:m-auto [&_p]:my-2"
                dangerouslySetInnerHTML={{
                  __html: xss(item["content:encoded"] || item["content"]),
                }}
              ></div>
            </CardContent>
            <CardFooter>
              <div className="text-zinc-400">
                Source:{" "}
                <a className="underline break-all" href={item.link}>
                  {item.link}
                </a>
              </div>
            </CardFooter>
          </Card>
        ))}
      </div>
      {error && <div className="text-red-600">Error: {error.toString()}</div>}
      {!parsed && <div className="text-zinc-400">Loading...</div>}
    </div>
  )
}

export default PreviewPage
