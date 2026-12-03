package com.pathomnemonic.cathology.core

import java.io.ByteArrayInputStream
import javax.xml.XMLConstants
import javax.xml.parsers.DocumentBuilderFactory
import org.w3c.dom.Element
import org.w3c.dom.Node

/** One episode as the show's RSS feed presents it. `enclosure` is the publisher's own file address from the feed; only https addresses are kept. */
data class FeedEpisode(val title: String, val enclosure: String, val bytes: Long?, val seconds: Int?)

/** A show's public RSS feed, read the way a podcast app reads it: the show's name and author and each episode's title and file address, as the feed gives them. */
data class PodcastFeed(val show: String, val author: String, val episodes: List<FeedEpisode>) {
    /** The episode whose title is `match` (ignoring case and surrounding spaces). */
    fun episode(titled: String): FeedEpisode? = episodes.firstOrNull { it.title.trim().equals(titled.trim(), ignoreCase = true) }

    companion object {
        /** Parses RSS text. Returns null if it is not a feed with at least one episode. External entities and DTDs are refused. */
        fun parse(xml: ByteArray): PodcastFeed? = runCatching {
            val f = DocumentBuilderFactory.newInstance()
            f.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true)
            f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true)
            val doc = f.newDocumentBuilder().parse(ByteArrayInputStream(xml))
            val channel = doc.documentElement.children("channel").firstOrNull() ?: return null
            val eps = channel.children("item").mapNotNull { item ->
                val title = item.children("title").firstOrNull()?.textContent?.trim().orEmpty()
                val enc = item.children("enclosure").firstOrNull()
                val url = enc?.getAttribute("url")?.trim().orEmpty()
                if (title.isEmpty() || !url.startsWith("https://")) null
                else FeedEpisode(title, url, enc?.getAttribute("length")?.toLongOrNull(), item.children("itunes:duration").firstOrNull()?.textContent?.let(::seconds))
            }
            if (eps.isEmpty()) null
            else PodcastFeed(channel.children("title").firstOrNull()?.textContent?.trim().orEmpty(), channel.children("itunes:author").firstOrNull()?.textContent?.trim().orEmpty(), eps)
        }.getOrNull()

        /** "00:07:34", "7:34" or "454" as seconds. */
        fun seconds(text: String): Int? {
            val parts = text.trim().split(":").map { it.toIntOrNull() }
            if (parts.isEmpty() || parts.any { it == null }) return null
            return parts.filterNotNull().fold(0) { a, b -> a * 60 + b }
        }

        private fun Element.children(name: String): List<Element> {
            val out = ArrayList<Element>(); var n: Node? = firstChild
            while (n != null) { if (n is Element && n.tagName == name) out.add(n); n = n.nextSibling }
            return out
        }
    }
}
