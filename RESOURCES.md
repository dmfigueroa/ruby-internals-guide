# Ruby Internals Resources

## Knowledge

- [RubyGems Guide: "Make Your Own Gem"](https://guides.rubygems.org/make-your-own-gem/)
  Official RubyGems guide to gem structure, entry files, building, installing, and releasing. Use for: how a gem is packaged and loaded in practice.
- [RubyGems Guide: "Specification Reference"](https://guides.rubygems.org/specification-reference/)
  Official reference for `.gemspec` fields like `files`, `add_dependency`, and `require_paths`. Use for: what gem metadata actually controls.
- [Ruby Docs: `Kernel#require`](https://docs.ruby-lang.org/en/master/Kernel.html#method-i-require)
  Official Ruby documentation for `require` and related loading behavior. Use for: what Ruby means when code says `require`.
- [Ruby Docs: Global Variables](https://docs.ruby-lang.org/en/master/language/globals_md.html)
  Official reference for globals including `$LOAD_PATH` / `$:`. Use for: the exact role of the load path.
- [Ruby Docs: `Module#include` and `Module#ancestors`](https://docs.ruby-lang.org/en/master/Module.html)
  Official documentation for how modules are mixed in and how to inspect the lookup chain. Use for: method lookup, `include`, and ancestor order.
- [Bundler Guide: Creating a Gem](https://bundler.io/guides/creating_gem.html)
  Bundler guide for scaffolding gems with `bundle gem`. Use for: modern gem workflow during hands-on practice.
- [Pat Shaughnessy, _Ruby Under a Microscope_](https://patshaughnessy.net/ruby-under-a-microscope)
  Respected book that connects Ruby behavior to internals. Use for: deeper follow-up once the surface mental model is stable.

## Wisdom (Communities)

- [Ruby-lang Community Hub](https://www.ruby-lang.org/en/community/)
  Official directory of Ruby communities, mailing lists, forums, and events. Use for: finding reputable places to ask internals questions.
- [ruby-talk mailing list / forum](https://rubytalk.org/)
  Long-running Ruby discussion venue with many experienced practitioners. Use for: sanity-checking terminology and asking language-level questions.
- [Ruby Central conferences](https://rubycentral.org/)
  High-signal talks and conference ecosystem around Ruby. Use for: learning how experienced Rubyists explain internals concepts.

## Gaps

- Need a particularly strong primary source for Bundler's activation and lockfile behavior beyond introductory guides.
