# 01 — How Gems Work

**Time:** 2–3 hours  
**Goal:** Understand what a gem is, how Bundler loads it, what `require` actually does, and how to build and publish your own.

---

## 1. What Is a Gem?

A gem is just a **directory with a specific structure**, zipped and given a `.gem` extension. Nothing magic — it's Ruby files plus metadata.

### Standard gem layout

```
my_gem/
├── my_gem.gemspec        # metadata: name, version, dependencies
├── lib/
│   ├── my_gem.rb         # entry point — what `require 'my_gem'` loads
│   └── my_gem/
│       └── version.rb    # version constant lives here by convention
├── spec/                 # or test/
│   └── my_gem_spec.rb
├── README.md
└── Gemfile               # only used during development
```

The `lib/` directory is the only thing that ends up in your project's load path. Everything else is scaffolding for development.

---

## 2. The `$LOAD_PATH` — How `require` Finds Files

When you write `require 'active_support'`, Ruby doesn't search your whole filesystem. It walks an array called `$LOAD_PATH` (also written `$:`) and looks for `active_support.rb` in each directory.

```ruby
# See what's in your load path right now
$LOAD_PATH.each { |p| puts p }
```

When a gem is **activated**, its `lib/` directory is appended to `$LOAD_PATH`. That's it. That's the whole trick.

```
Before gem activation:
  $LOAD_PATH = ["/usr/local/lib/ruby/3.2.0", ...]

After `gem 'activesupport'` is activated:
  $LOAD_PATH = [
    "/path/to/gems/activesupport-7.1.0/lib",  # ← prepended
    "/usr/local/lib/ruby/3.2.0",
    ...
  ]

require 'active_support'
  → Ruby finds /path/to/gems/activesupport-7.1.0/lib/active_support.rb ✓
```

---

## 3. How Bundler Loads Gems

```
Gemfile
  │
  ▼  bundle install
Gemfile.lock  (pinned dependency graph — exact versions)
  │
  ▼  bundle exec ruby app.rb   (or rails server)
Bundler.setup
  │  activates only the gems in Gemfile.lock
  │  adds each gem's lib/ to $LOAD_PATH
  ▼
require 'my_gem'
  │  Ruby walks $LOAD_PATH, finds lib/my_gem.rb
  ▼
Your code runs
```

**Why `bundle exec`?** Without it, your system Ruby might have different gem versions activated. `bundle exec` ensures the exact versions from `Gemfile.lock` are used.

### What `Gemfile.lock` looks like

```
GEM
  remote: https://rubygems.org/
  specs:
    activesupport (7.1.0)
      concurrent-ruby (~> 1.0, >= 1.0.2)
      i18n (>= 1.6, < 2)
      ...

BUNDLED WITH
   2.4.10
```

The lock file is a **resolved dependency graph**. Bundler solved the version constraints once; from then on it just reads the answer.

---

## 4. Anatomy of a `.gemspec`

```ruby
# my_gem.gemspec
Gem::Specification.new do |spec|
  spec.name        = "my_gem"
  spec.version     = "0.1.0"
  spec.summary     = "One sentence about what this gem does"
  spec.description = "Longer description"
  spec.authors     = ["Your Name"]
  spec.email       = ["you@example.com"]
  spec.homepage    = "https://github.com/you/my_gem"
  spec.license     = "MIT"

  spec.files       = Dir["lib/**/*", "README.md"]  # what gets packaged
  spec.require_paths = ["lib"]                      # added to $LOAD_PATH

  spec.add_dependency "activesupport", ">= 7.0"         # runtime dependency
  spec.add_development_dependency "rspec", "~> 3.12"    # dev only
end
```

`require_paths` is the key line — it's what tells RubyGems which directory to add to `$LOAD_PATH`.

---

## 5. Build Your Own Gem (Hands-On)

### Step 1 — Scaffold with Bundler

```bash
bundle gem greeter
cd greeter
```

Bundler generates the full structure for you. Open `lib/greeter.rb`.

### Step 2 — Add your code

```ruby
# lib/greeter.rb
require_relative "greeter/version"

module Greeter
  def self.hello(name)
    "Hello, #{name}! Welcome to Ruby gems."
  end
end
```

```ruby
# lib/greeter/version.rb
module Greeter
  VERSION = "0.1.0"
end
```

### Step 3 — Fill in the gemspec

Open `greeter.gemspec` and fill in `spec.summary` (Bundler leaves it as a TODO).

### Step 4 — Build and install locally

```bash
gem build greeter.gemspec
# Creates greeter-0.1.0.gem

gem install greeter-0.1.0.gem
# Installs to your local gem store
```

### Step 5 — Use it in IRB

```bash
irb
```

```ruby
require 'greeter'
Greeter.hello("World")   # => "Hello, World! Welcome to Ruby gems."
```

### Step 6 — Uninstall when done

```bash
gem uninstall greeter
```

---

## 6. Publishing to RubyGems (Conceptual)

You don't need to actually publish to follow this. Here's the full flow:

```bash
# 1. Create a free account at rubygems.org
# 2. Set up credentials
gem signin

# 3. Build
gem build greeter.gemspec

# 4. Push
gem push greeter-0.1.0.gem
```

After that, anyone in the world can `gem install greeter` or add it to their `Gemfile`.

**Versioning:** Follow [Semantic Versioning](https://semver.org/) — `MAJOR.MINOR.PATCH`. The `~>` operator in gemspecs means "pessimistic constraint": `~> 2.3` means `>= 2.3, < 3.0`.

---

## 7. How `require_relative` vs `require` Differ

```ruby
require 'greeter'          # looks in $LOAD_PATH
require_relative 'version' # looks relative to the current file's directory
```

Inside a gem, you almost always use `require_relative` to load sub-files, and `require` to load external dependencies. This is why `lib/greeter.rb` does `require_relative "greeter/version"`.

---

## Exercises

### Exercise 1 — Explore an existing gem

```bash
gem contents activesupport | head -30
```

Then find where `String#blank?` is defined:

```bash
gem contents activesupport | grep core_ext/string
```

Open that file and read it. Notice how it uses `require_relative` internally, and how the entry point (`lib/active_support.rb`) just requires a bunch of sub-files.

**Reflection questions:**
- How many files does activesupport ship?
- What does `require 'active_support/core_ext/string/blank'` do differently from `require 'active_support/all'`?

### Exercise 2 — Build and use the `greeter` gem

Follow steps 1–5 above. Then extend it:

1. Add a `Greeter.farewell(name)` method
2. Bump the version to `0.1.1` in `version.rb` and the gemspec
3. Rebuild, reinstall, verify in IRB

**Bonus:** Add an RSpec test. Run `bundle exec rspec` from inside the gem directory.

---

## Resources

- [RubyGems Guide — Make Your Own Gem](https://guides.rubygems.org/make-your-own-gem/)
- [Bundler Guide — Creating a Gem](https://bundler.io/guides/creating_gem.html)
- [RubyGuides — Gems, Gemfiles, and Bundler](https://www.rubyguides.com/2018/09/ruby-gems-gemfiles-bundler/)
- [RubyGems Patterns](https://guides.rubygems.org/patterns/)
- **YouTube:** Search "GoRails creating a Ruby gem from scratch" or "RubyConf bundler under the hood"

---

## What's Next

You now understand how gems get loaded. In [Module 02](02-method-lookup.md), we'll look at what happens after a file is loaded — specifically, how Ruby decides which method to call when you write `obj.some_method`.
