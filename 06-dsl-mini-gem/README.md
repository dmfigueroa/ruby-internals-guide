# 06 — DSL Mini-Gem: `SimpleValidate`

**Time:** 4–5 hours  
**Goal:** Build a publishable gem from scratch that adds a `validates` class macro to any Ruby class. This module ties together everything from 01–05.

---

## What You're Building

A gem called `simple_validate` that lets you do this:

```ruby
require 'simple_validate'

class User
  include SimpleValidate
  attr_accessor :name, :email, :age

  validates :name,  presence: true
  validates :email, presence: true, length: { min: 5 }
  validates :age,   numericality: { min: 0, max: 150 }
end

u = User.new
u.name  = ""
u.email = "a"
u.age   = 200

u.valid?   # => false
u.errors
# => [
#   "name can't be blank",
#   "email is too short (minimum 5 characters)",
#   "age must be between 0 and 150"
# ]
```

---

## What This Teaches

| Concept | Where used |
|---------|-----------|
| `self.included` hook | Module 03 — triggered when `include SimpleValidate` runs |
| `extend ClassMethods` | Module 04 — adds `validates` as a class method |
| Class macro pattern | Module 05 — `validates` stores rules declaratively |
| Instance variables on the class | Module 03 — `@_validations` lives on the class, not instances |
| `define_method` | Module 05 — used to build `valid?` dynamically |
| Full gem lifecycle | Module 01 — gemspec, build, install, require |

---

## Step-by-Step Walkthrough

### Step 1 — Scaffold the gem

```bash
bundle gem simple_validate
cd simple_validate
```

Bundler creates:
```
simple_validate/
├── lib/
│   ├── simple_validate.rb
│   └── simple_validate/
│       └── version.rb
├── spec/
│   ├── spec_helper.rb
│   └── simple_validate_spec.rb
├── simple_validate.gemspec
├── Gemfile
└── README.md
```

---

### Step 2 — Fill in the gemspec

Open `simple_validate.gemspec` and set:
```ruby
spec.summary     = "Simple validation DSL for plain Ruby objects"
spec.description = "Adds a validates class macro to any Ruby class"
spec.homepage    = "https://github.com/yourname/simple_validate"
```

Add RSpec as a dev dependency (Bundler may have already added it):
```ruby
spec.add_development_dependency "rspec", "~> 3.12"
```

---

### Step 3 — Core implementation

Replace `lib/simple_validate.rb` with:

```ruby
# lib/simple_validate.rb
require_relative "simple_validate/version"
require_relative "simple_validate/validations"

module SimpleValidate
  def self.included(base)
    base.extend(ClassMethods)
    base.instance_variable_set(:@_validations, [])
  end

  module ClassMethods
    def validates(field, **rules)
      @_validations << { field: field, rules: rules }
    end

    def validations
      @_validations
    end

    # Inherited classes get their own validations array
    def inherited(subclass)
      subclass.instance_variable_set(:@_validations, @_validations.dup)
      super
    end
  end

  def valid?
    @errors = []
    self.class.validations.each do |validation|
      Validations.run(self, validation[:field], validation[:rules], @errors)
    end
    @errors.empty?
  end

  def errors
    @errors || []
  end
end
```

---

### Step 4 — Extract validations into their own file

Create `lib/simple_validate/validations.rb`:

```ruby
# lib/simple_validate/validations.rb
module SimpleValidate
  module Validations
    def self.run(record, field, rules, errors)
      value = record.send(field)

      if rules[:presence] && value.to_s.strip.empty?
        errors << "#{field} can't be blank"
        return  # no point checking other rules if blank
      end

      if (length_opts = rules[:length])
        min = length_opts[:min]
        if min && value.to_s.length < min
          errors << "#{field} is too short (minimum #{min} characters)"
        end
      end

      if (num_opts = rules[:numericality])
        unless value.is_a?(Numeric)
          errors << "#{field} must be a number"
        else
          if num_opts[:min] && value < num_opts[:min]
            errors << "#{field} must be at least #{num_opts[:min]}"
          end
          if num_opts[:max] && value > num_opts[:max]
            errors << "#{field} must be at most #{num_opts[:max]}"
          end
        end
      end
    end
  end
end
```

---

### Step 5 — Write RSpec tests

Replace `spec/simple_validate_spec.rb`:

```ruby
require "simple_validate"

RSpec.describe SimpleValidate do
  let(:klass) do
    Class.new do
      include SimpleValidate
      attr_accessor :name, :email, :age

      validates :name,  presence: true
      validates :email, presence: true, length: { min: 5 }
      validates :age,   numericality: { min: 0, max: 150 }
    end
  end

  subject(:record) { klass.new }

  context "when all fields are valid" do
    before do
      record.name  = "Alice"
      record.email = "alice@example.com"
      record.age   = 30
    end

    it { is_expected.to be_valid }
    it "has no errors" do
      record.valid?
      expect(record.errors).to be_empty
    end
  end

  context "when name is blank" do
    before { record.name = ""; record.email = "alice@x.com"; record.age = 30 }

    it { is_expected.not_to be_valid }
    it "has a presence error" do
      record.valid?
      expect(record.errors).to include("name can't be blank")
    end
  end

  context "when email is too short" do
    before { record.name = "Alice"; record.email = "a"; record.age = 30 }

    it "has a length error" do
      record.valid?
      expect(record.errors).to include("email is too short (minimum 5 characters)")
    end
  end

  context "when age is out of range" do
    before { record.name = "Alice"; record.email = "alice@x.com"; record.age = 200 }

    it "has a numericality error" do
      record.valid?
      expect(record.errors).to include("age must be at most 150")
    end
  end

  describe "inheritance" do
    let(:subclass) do
      Class.new(klass) do
        attr_accessor :bio
        validates :bio, presence: true
      end
    end

    it "inherits parent validations" do
      obj = subclass.new
      obj.bio = "..."
      obj.valid?
      expect(obj.errors).to include("name can't be blank")
    end

    it "adds its own validations" do
      obj = subclass.new
      obj.name = "Bob"; obj.email = "bob@x.com"; obj.age = 25; obj.bio = ""
      obj.valid?
      expect(obj.errors).to include("bio can't be blank")
    end
  end
end
```

Run tests:
```bash
bundle exec rspec
```

All should pass.

---

### Step 6 — Build and install locally

```bash
gem build simple_validate.gemspec
gem install simple_validate-0.1.0.gem
```

Test in IRB:
```bash
irb
```
```ruby
require 'simple_validate'

class Product
  include SimpleValidate
  attr_accessor :title, :price

  validates :title, presence: true
  validates :price, numericality: { min: 0 }
end

p = Product.new
p.title = ""
p.price = -5
p.valid?
p.errors
# => ["title can't be blank", "price must be at least 0"]
```

---

### Step 7 — (Optional) Publish to RubyGems

```bash
gem signin                              # log in to rubygems.org
gem push simple_validate-0.1.0.gem     # publish
```

Anyone can now `gem install simple_validate`.

---

## What Each Part Demonstrates

```
SimpleValidate module
  │
  ├── self.included(base)
  │     └── base.extend(ClassMethods)   ← Module 04
  │           gives the including class a `validates` class method
  │
  ├── ClassMethods module
  │     └── validates(:field, **rules)  ← Module 05 class macro
  │           stores rules in @_validations (class-level ivar, Module 03)
  │
  ├── def valid?
  │     └── iterates @_validations, delegates to Validations.run
  │           uses self.send(field) — Module 07!
  │
  └── def errors
        └── returns @errors (instance-level ivar)
```

---

## Extension Challenges

After you have the gem working, try these:

1. **Add a `format` validator** — `validates :email, format: { with: /\A[\w+\-.]+@[a-z\d\-.]+\.[a-z]+\z/i }`
2. **Add custom messages** — `validates :name, presence: true, message: "Name is required"`
3. **Add `validate` (singular)** — accepts a method name or block: `validate :check_something` or `validate { errors << "..." if ... }`
4. **Add `valid!`** — raises an exception if invalid
5. **Make validators composable** — extract each rule type into its own class (`PresenceValidator`, `LengthValidator`)

---

## Resources

- [RubyGems Guide — Make Your Own Gem](https://guides.rubygems.org/make-your-own-gem/)
- [Bundler — Creating a Gem](https://bundler.io/guides/creating_gem.html)
- [ActiveModel::Validations source](https://github.com/rails/rails/blob/main/activemodel/lib/active_model/validations.rb) — the real thing, for comparison
