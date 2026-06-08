# 05 — DSL Techniques

**Time:** 3 hours  
**Goal:** Learn the four core Ruby techniques for building DSLs — `instance_eval`, `define_method`, `method_missing`, and class macros. Build two mini-DSLs from scratch.

---

## What Is a DSL?

A **Domain-Specific Language** is an API designed to read like prose for a specific domain. Ruby's flexibility makes it excellent for internal DSLs — code that looks like configuration but is actually just Ruby.

You've already used DSLs without realizing it:

```ruby
# Rails routes (a DSL)
Rails.application.routes.draw do
  get "/home", to: "pages#home"
  resources :users
end

# RSpec (a DSL)
describe User do
  it "validates presence of name" do
    expect(User.new).not_to be_valid
  end
end

# ActiveRecord (a DSL)
class User < ApplicationRecord
  validates :name, presence: true
  has_many :posts
end
```

Each uses one or more of the four techniques below.

---

## Technique 1: `instance_eval` — Change `self` in a Block

`instance_eval` executes a block **in the context of a receiver object** — meaning `self` inside the block becomes that object. This lets callers write code that looks like it's "inside" the object.

```ruby
class Router
  attr_reader :routes

  def initialize
    @routes = {}
  end

  def draw(&block)
    instance_eval(&block)   # self inside the block becomes this Router
    self
  end

  def get(path, to:)
    @routes[path] = { method: :get, controller: to }
  end
end

router = Router.new
router.draw do
  get "/home",  to: "pages#home"
  get "/about", to: "pages#about"
end

router.routes
# => {"/home"=>{method: :get, controller: "pages#home"}, ...}
```

**Why it works:** Inside `draw`'s block, `self` is the `Router` instance. So `get` resolves to `self.get`, which is the instance method.

**Trade-off:** Inside an `instance_eval` block, the caller loses access to their own `self`. This is fine for configuration but awkward if they need local variables or helper methods from their context. Use `yield self` instead when callers need both contexts:

```ruby
def configure
  yield self    # caller keeps their own self, receives router as argument
end

router.configure do |r|
  r.get "/home", to: "pages#home"
end
```

---

## Technique 2: `define_method` — Create Methods Dynamically

`define_method` creates a method at runtime from a string name and a block. It's the backbone of class macros.

```ruby
class Report
  [:pdf, :csv, :html].each do |format|
    define_method("export_#{format}") do
      "Exporting report as #{format.upcase}"
    end
  end
end

r = Report.new
r.export_pdf    # => "Exporting report as PDF"
r.export_csv    # => "Exporting report as CSV"
r.export_html   # => "Exporting report as HTML"
```

The block **closes over** variables in scope — including the loop variable `format`. This is the critical difference from `def`: `define_method` captures closures.

```ruby
class Greeter
  def self.greet_in(language, greeting)
    define_method("greet_in_#{language}") do |name|
      "#{greeting}, #{name}!"
    end
  end

  greet_in :english, "Hello"
  greet_in :spanish, "Hola"
  greet_in :arabic,  "مرحبا"
end

g = Greeter.new
g.greet_in_english("Alice")   # => "Hello, Alice!"
g.greet_in_spanish("Luis")    # => "Hola, Luis!"
```

---

## Technique 3: `method_missing` + `respond_to_missing?`

When Ruby can't find a method in the lookup chain, it calls `method_missing` on the object. Override it to **catch unknown method calls** and handle them dynamically.

```ruby
class FlexibleConfig
  def initialize
    @data = {}
  end

  def method_missing(name, *args)
    key = name.to_s

    if key.end_with?("=")
      @data[key.chomp("=")] = args.first   # setter: config.timeout = 30
    elsif @data.key?(key)
      @data[key]                            # getter: config.timeout
    else
      super                                 # unknown — let Ruby raise
    end
  end

  def respond_to_missing?(name, include_private = false)
    key = name.to_s.chomp("=")
    @data.key?(key) || super
  end
end

config = FlexibleConfig.new
config.timeout = 30
config.retries = 3
config.timeout    # => 30
config.retries    # => 3
config.unknown    # => NoMethodError (falls through to super)
```

**Always implement `respond_to_missing?`** — without it, `config.respond_to?(:timeout)` returns `false` even though the call works. This breaks libraries that check responsiveness before calling.

**`super` in `method_missing`:** Calling `super` passes the unknown method up to the next `method_missing` in the chain (eventually reaching `BasicObject` which raises `NoMethodError`). Don't eat all unknown methods — only handle what you explicitly support.

---

## Technique 4: Class Macros

A **class macro** is a class method that, when called in a class body, configures or defines behavior for instances. `attr_accessor`, `has_many`, `validates` are all class macros.

```ruby
class MyClass
  attr_accessor :name   # this is a class macro call — equivalent to:
end

# What attr_accessor actually does:
class MyClass
  def name
    @name
  end

  def name=(val)
    @name = val
  end
end
```

Building your own:

```ruby
class Base
  def self.has_role(*roles)
    roles.each do |role|
      define_method("#{role}?") do
        @role == role.to_s
      end
    end

    define_method(:role=) do |r|
      @role = r.to_s
    end
  end
end

class User < Base
  has_role :admin, :moderator, :guest
end

u = User.new
u.role = "admin"
u.admin?      # => true
u.moderator?  # => false
u.guest?      # => false
```

**Class macro pattern:**
1. Define a class method (the macro itself)
2. Inside it, use `define_method` to generate instance methods
3. Call the macro in the class body with declarative syntax

---

## Technique 5: Builder Pattern with Blocks

A common DSL pattern for configuration objects:

```ruby
class Server
  attr_reader :host, :port, :ssl

  def initialize
    @host = "localhost"
    @port = 3000
    @ssl  = false
  end

  def self.configure(&block)
    server = new
    block.call(server)   # or: server.instance_eval(&block)
    server
  end
end

server = Server.configure do |s|
  s.host = "example.com"
  s.port = 443
  s.ssl  = true
end

server.host   # => "example.com"
```

This is how gems like Devise, Sidekiq, and Kaminari expose their configuration APIs.

---

## Putting It Together: A Mini Router DSL

Here's a complete example that uses `instance_eval` + `define_method` + class macros:

```ruby
class Router
  METHODS = [:get, :post, :put, :patch, :delete].freeze

  attr_reader :routes

  def initialize
    @routes = []
  end

  # Generate get/post/put/patch/delete methods dynamically
  METHODS.each do |verb|
    define_method(verb) do |path, to:|
      @routes << { verb: verb, path: path, controller: to }
    end
  end

  def draw(&block)
    instance_eval(&block)
    self
  end

  def match(path)
    @routes.find { |r| r[:path] == path }
  end
end

router = Router.new.draw do
  get    "/",       to: "home#index"
  post   "/login",  to: "sessions#create"
  delete "/logout", to: "sessions#destroy"
end

router.match("/")        # => {verb: :get, path: "/", controller: "home#index"}
router.match("/login")   # => {verb: :post, ...}
router.routes.length     # => 3
```

---

## Exercises

### Exercise 1 — Router DSL with `instance_eval`

Build the `Router` DSL above from scratch. Then extend it:

1. Add a `namespace` method that prefixes all routes defined inside it:
   ```ruby
   router.draw do
     namespace :api do
       get "/users", to: "api/users#index"
     end
   end
   # stored as: { path: "/api/users", ... }
   ```
2. Add a `Router#to_table` method that prints routes in a formatted table.

---

### Exercise 2 — Config DSL with `method_missing`

Build a `Config` class that:
1. Accepts any setter (`config.timeout = 30`, `config.base_url = "..."`)
2. Returns values via matching getters
3. Raises `KeyError` (not `NoMethodError`) for unknown getters
4. Implements `respond_to_missing?` correctly
5. Has a `to_h` method returning all stored values

```ruby
config = Config.new
config.timeout  = 30
config.base_url = "https://api.example.com"
config.retries  = 3

config.timeout    # => 30
config.to_h       # => {"timeout"=>30, "base_url"=>"...", "retries"=>3}
config.unknown    # => KeyError: unknown config key: unknown
```

Verify: `config.respond_to?(:timeout)` returns `true`.

---

## Resources

- [RubyGuides — method_missing](https://www.rubyguides.com/2017/11/method-missing/)
- [RubyGuides — instance_eval](https://www.rubyguides.com/2018/11/instance-eval/)
- [Practicing Ruby — Writing a DSL](https://practicingruby.com/articles/building-a-dsl)
- **Book:** Metaprogramming Ruby 2 — Paolo Perrotta, Chapters 1–4 (the essential DSL reference)
- **YouTube:** Search "Ruby DSL tutorial instance_eval" or "RubyConf metaprogramming building DSLs"
- **Real-world DSL to read:** [Sinatra source (lib/sinatra/base.rb)](https://github.com/sinatra/sinatra/blob/main/lib/sinatra/base.rb) — uses all these techniques

---

## What's Next

In [Module 06](06-dsl-mini-gem/README.md), you'll combine everything — `self.included`, `extend`, `define_method`, class macros — into a **complete, publishable gem** with a real DSL: `SimpleValidate`.
