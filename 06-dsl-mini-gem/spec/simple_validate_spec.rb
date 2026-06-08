# frozen_string_literal: true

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
      obj.bio = "some bio"
      obj.valid?
      expect(obj.errors).to include("name can't be blank")
    end

    it "adds its own validations without affecting parent" do
      obj = subclass.new
      obj.name = "Bob"; obj.email = "bob@x.com"; obj.age = 25; obj.bio = ""
      obj.valid?
      expect(obj.errors).to include("bio can't be blank")

      parent_obj = klass.new
      parent_obj.name = "Alice"; parent_obj.email = "alice@x.com"; parent_obj.age = 25
      expect(parent_obj).to be_valid
    end
  end
end
